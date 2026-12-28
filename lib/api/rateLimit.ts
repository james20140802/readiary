import { NextResponse } from 'next/server';

/**
 * 계정별 요청 횟수 제한. 한도 숫자와 세는 일은 DB(`rate_limit_rule`, `take_rate_limit`,
 * 표마다 붙은 BEFORE INSERT 트리거)가 맡고, 여기는 거절을 429와 한국어 안내로 바꾸는 일만 한다.
 * 창은 10분(burst)과 한국 날짜 하루(daily) 두 가지다.
 */
export type RateLimitAction =
  | 'book_search'
  | 'friend_search'
  | 'like'
  | 'comment'
  | 'debate'
  | 'debate_answer'
  | 'debate_reply'
  | 'debate_report';

export type RateLimitWindow = 'burst' | 'daily';

/** 무엇을 너무 많이 했는지 — "짧은 시간에 …", "오늘은 …" 뒤에 붙는다 */
const DID_TOO_MUCH: Record<RateLimitAction, string> = {
  book_search: '책을 너무 많이 찾았어요',
  friend_search: '친구를 너무 많이 찾았어요',
  like: '좋아요를 너무 많이 눌렀어요',
  comment: '댓글을 너무 많이 남겼어요',
  debate: '토론을 너무 많이 열었어요',
  debate_answer: '답을 너무 많이 남겼어요',
  debate_reply: '답글을 너무 많이 남겼어요',
  debate_report: '신고를 너무 많이 보냈어요',
};

const isAction = (value: unknown): value is RateLimitAction =>
  typeof value === 'string' && Object.hasOwn(DID_TOO_MUCH, value);

export function rateLimitMessage(action: RateLimitAction, window: RateLimitWindow): string {
  return window === 'daily'
    ? `오늘은 ${DID_TOO_MUCH[action]}. 내일 다시 해 주세요.`
    : `짧은 시간에 ${DID_TOO_MUCH[action]}. 10분쯤 뒤에 다시 해 주세요.`;
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 지금 창이 끝날 때까지 남은 초. 10분 창은 시각을 600초로 나눈 경계, 하루 창은 한국 자정이다 */
export function retryAfterSeconds(window: RateLimitWindow, now = Date.now()): number {
  if (window === 'burst') return 600 - (Math.floor(now / 1000) % 600);
  const day = 24 * 60 * 60 * 1000;
  const sinceKstMidnight = (now + KST_OFFSET_MS) % day;
  return Math.ceil((day - sinceKstMidnight) / 1000);
}

export function rateLimitResponse(
  action: RateLimitAction,
  window: RateLimitWindow,
  headers: Record<string, string> = {}
) {
  return NextResponse.json(
    { code: 'rate_limited', error: rateLimitMessage(action, window) },
    {
      status: 429,
      headers: { ...headers, 'Retry-After': String(retryAfterSeconds(window)) },
    }
  );
}

interface DbError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

/** 트리거가 던진 거절(SQLSTATE PT429, hint = 창, detail = 행동)이면 그 내용을, 아니면 null */
export function rateLimitFromError(
  error: DbError | null | undefined
): { action: RateLimitAction; window: RateLimitWindow } | null {
  if (!error || error.code !== 'PT429' || error.message !== 'rate_limited') return null;
  if (!isAction(error.details)) return null;
  return { action: error.details, window: error.hint === 'daily' ? 'daily' : 'burst' };
}

/** 트리거 거절이면 429 응답, 아니면 null — 쓰기 라우트의 오류 분기 맨 앞에 둔다 */
export function rateLimitedByDb(
  error: DbError | null | undefined,
  headers?: Record<string, string>
): NextResponse | null {
  const limited = rateLimitFromError(error);
  return limited ? rateLimitResponse(limited.action, limited.window, headers) : null;
}

interface RpcClient {
  rpc(
    fn: string,
    args: Record<string, unknown>
  ): PromiseLike<{ data: unknown; error: DbError | null }>;
}

/**
 * 행을 남기지 않는 요청(책 검색·친구 찾기)이 쓰기 전에 한 번 센다. 넘었으면 429 응답, 아니면 null.
 * 세는 RPC가 실패하면(마이그레이션 적용 전 등) 막지 않고 로그만 남긴다 — 제한 때문에 기능이 멈추지 않게 한다.
 */
export async function takeRateLimit(
  supabase: RpcClient,
  action: RateLimitAction
): Promise<NextResponse | null> {
  const { data, error } = await supabase.rpc('take_rate_limit', { p_action: action });
  if (error) {
    console.error('[rate-limit] take failed', action, error.code ?? 'unknown');
    return null;
  }
  if (data === 'burst' || data === 'daily') return rateLimitResponse(action, data);
  return null;
}
