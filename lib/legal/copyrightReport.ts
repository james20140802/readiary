/**
 * 저작권 침해 신고 폼 — 권리자는 대개 회원이 아니므로 로그인 없이 /copyright 에서 보낸다.
 *
 * 신고는 DB(`copyright_reports`, 서버만 읽고 쓴다)에 보관하고, 운영자에게는 "새 신고 n건" 알림만 하루 한 통까지
 * 메일로 보낸다(lib/legal/copyrightNotice.ts). 신고가 몰려도 가입 메일과 같이 쓰는 발송 한도를 쓰지 않고,
 * 메일함에 신고인 정보가 쌓이지 않는다. 서비스는 신고자 주소로 메일을 보내지 않는다(남의 주소로 메일을 쏘는 데 쓰이지 않게).
 */

export const REPORT_LIMITS = {
  name: 60,
  email: 254,
  phone: 30,
  workTitle: 200,
  workAuthor: 100,
  location: 500,
  evidence: 2000,
  details: 2000,
} as const;

/** 사람이 폼을 읽고 채우는 데 걸리는 최소 시간 — 이보다 빨리 오면 자동 제출로 본다 */
export const REPORT_MIN_FILL_MS = 3000;
/**
 * 하루(KST) 동안 폼으로 받는 신고 수. 로그인 없이 받는 폼이라 자동 요청이 DB를 끝없이 채우지 못하게 묶는다.
 * 넘으면 안내한 전자우편으로 받는다. 메일은 신고 수와 상관없이 하루 한 통이라 이 수는 넉넉히 둔다.
 */
export const REPORT_DAILY_LIMIT = 100;

/**
 * 신고 폼을 여는 시각 — 신고인 정보 처리를 적은 개인정보처리방침 개정판(12월 22일 공고)이 시행되는 날이다.
 * 방침에 적히기 전에는 폼으로 개인정보를 받지 않고, 안내한 전자우편으로 받는다.
 * 12월 29일 시행한 방침·약관(lib/legal/archive.ts `PRIVACY_2026_12_29`, `TERMS_2026_12_29`)의 시행일에 고정한다 —
 * 2026년 12월 29일 공고한 개정판의 시행일(`TERMS_EFFECTIVE`, 2027년 1월 5일)을 따라 밀리면 안 된다.
 */
export const REPORT_FORM_OPENS_AT = '2026-12-29T00:00:00+09:00';
export const REPORT_FORM_OPENS_LABEL = '2026년 12월 29일';

export function reportFormOpen(now: number = Date.now()): boolean {
  return now >= Date.parse(REPORT_FORM_OPENS_AT);
}

export interface CopyrightReport {
  name: string;
  email: string;
  phone: string | null;
  workTitle: string;
  workAuthor: string | null;
  location: string;
  evidence: string;
  details: string | null;
}

export type ReportField = keyof CopyrightReport | 'confirm';

export type ReportParse =
  | { ok: true; report: CopyrightReport }
  | { ok: false; reason: 'bot' }
  | { ok: false; reason: 'invalid'; fields: ReportField[] };

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  // 메일 머리글에 들어가는 값은 줄바꿈으로 머리글을 늘릴 수 없게 한다(본문 칸은 줄바꿈을 살린다)
  const trimmed = value.replace(/\r\n?/g, '\n').trim();
  if (trimmed === '' || trimmed.length > max) return null;
  return trimmed;
}

function oneLine(value: unknown, max: number): string | null {
  const t = text(value, max);
  return t && !t.includes('\n') ? t : null;
}

/**
 * 폼 본문을 검사한다. `website`는 사람에게 보이지 않는 빈칸(봇 걸러 내기)이고,
 * `elapsedMs`는 폼을 연 뒤 보낼 때까지 걸린 시간(ms)이다. 브라우저 안에서 잰 경과 시간이라
 * 기기 시계가 서버와 달라도 사람의 제출을 잘못 거르지 않는다.
 */
export function parseCopyrightReport(body: unknown): ReportParse {
  if (!body || typeof body !== 'object') return { ok: false, reason: 'invalid', fields: [] };
  const b = body as Record<string, unknown>;

  if (typeof b.website === 'string' && b.website.trim() !== '') return { ok: false, reason: 'bot' };
  const elapsed = typeof b.elapsedMs === 'number' ? b.elapsedMs : NaN;
  if (!Number.isFinite(elapsed) || elapsed < REPORT_MIN_FILL_MS)
    return { ok: false, reason: 'bot' };

  const fields: ReportField[] = [];
  const name = oneLine(b.name, REPORT_LIMITS.name);
  const emailRaw = oneLine(b.email, REPORT_LIMITS.email);
  const email = emailRaw && EMAIL.test(emailRaw) ? emailRaw : null;
  const phoneGiven = typeof b.phone === 'string' && b.phone.trim() !== '';
  const phone = phoneGiven ? oneLine(b.phone, REPORT_LIMITS.phone) : null;
  const workTitle = oneLine(b.workTitle, REPORT_LIMITS.workTitle);
  const authorGiven = typeof b.workAuthor === 'string' && b.workAuthor.trim() !== '';
  const workAuthor = authorGiven ? oneLine(b.workAuthor, REPORT_LIMITS.workAuthor) : null;
  const location = text(b.location, REPORT_LIMITS.location);
  const evidence = text(b.evidence, REPORT_LIMITS.evidence);
  const detailsGiven = typeof b.details === 'string' && b.details.trim() !== '';
  const details = detailsGiven ? text(b.details, REPORT_LIMITS.details) : null;

  if (!name) fields.push('name');
  if (!email) fields.push('email');
  if (phoneGiven && !phone) fields.push('phone');
  if (!workTitle) fields.push('workTitle');
  if (authorGiven && !workAuthor) fields.push('workAuthor');
  if (!location) fields.push('location');
  if (!evidence) fields.push('evidence');
  if (detailsGiven && !details) fields.push('details');
  if (b.confirm !== true) fields.push('confirm');

  if (fields.length > 0) return { ok: false, reason: 'invalid', fields };
  return {
    ok: true,
    report: {
      name: name!,
      email: email!,
      phone,
      workTitle: workTitle!,
      workAuthor,
      location: location!,
      evidence: evidence!,
      details,
    },
  };
}

/** 운영자에게 가는 알림 메일 — 신고 내용과 신고인 정보는 넣지 않고, 건수와 처리 순서만 적는다 */
export function noticeEmail(count: number) {
  const subject = `[Readiary] 새 저작권 침해 신고 ${count}건`;
  const text = `지난 알림 뒤로 저작권 침해 신고가 ${count}건 들어왔어요.

Supabase 대시보드의 Table Editor에서 copyright_reports 표를 열어 확인해 주세요.
처리를 마치면 그 행의 handled_at에 날짜를 넣어 주세요. 그날부터 1년이 지나면 자동으로 지워져요.

---
처리 순서(저작권법 제103조, 시행령 제41조~제43조)
1. 권리 소명이 있으면 지체 없이 해당 기록을 보이지 않게 한다.
2. 중단한 날부터 3일 안에 신고자와 기록을 올린 회원에게 알리고, 회원에게는 신고서 사본과 함께 30일 안에 재개를 요구할 수 있다고 알린다.
3. 회원이 재개를 요구하면 3일 안에 확인하고, 정당하면 요구받은 날부터 7일 뒤 14일 안에 다시 보이게 하며 그 날짜를 신고자에게 미리 알린다. 신고자가 그 전에 소송을 냈다고 알려 오면 재개하지 않는다.

이 메일은 하루 한 통까지만 가요.`;
  return { subject, text };
}
