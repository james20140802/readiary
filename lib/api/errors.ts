import { NextResponse } from 'next/server';

/** DB·내부 오류로 요청을 끝내지 못했을 때 독자에게 보이는 문구 */
export const SERVER_ERROR_MESSAGE = '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';

type LoggableError = { code?: string | null; message?: string | null };

/**
 * DB 오류 원문(테이블·제약 이름이 섞인다)은 서버 로그에만 남기고, 응답에는 정해 둔 문구만 싣는다.
 * `scope`는 로그에서 어느 라우트인지 찾기 위한 표식이다.
 */
export function serverError(scope: string, error: LoggableError | null | undefined) {
  console.error(`[${scope}]`, error?.code ?? 'unknown', error?.message ?? '');
  return NextResponse.json({ error: SERVER_ERROR_MESSAGE }, { status: 500 });
}
