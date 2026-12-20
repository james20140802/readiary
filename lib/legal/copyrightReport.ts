/**
 * 저작권 침해 신고 폼 — 권리자는 대개 회원이 아니므로 로그인 없이 /copyright 에서 보낸다.
 *
 * 신고는 DB에 쌓지 않고 운영자 메일함(`NEXT_PUBLIC_SUPPORT_EMAIL`)으로만 보낸다. 처리 기한(중단 뒤 3일 안에 통보)을
 * 지키려면 운영자가 곧바로 알아야 하고, 신고자의 개인정보를 서비스 DB에 따로 두지 않기 위해서다.
 * 신고자 메일 주소는 답장 주소(reply_to)로만 쓰고, 그 주소로 서비스가 메일을 보내지 않는다(남의 주소로 메일을 쏘는 데 쓰이지 않게).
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
 * 하루(KST) 동안 폼으로 받는 신고 수. 로그인 없이 받는 폼이라 한 사람이 운영자 메일함과 가입 메일과 같이 쓰는
 * 발송 한도(Resend 하루 100통)를 다 쓰지 못하게 한다. 넘으면 안내한 전자우편으로 받는다.
 */
export const REPORT_DAILY_LIMIT = 20;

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

/** 운영자에게 가는 메일 — 처리 기한을 함께 적어 놓친 단계가 없게 한다 */
export function reportEmail(report: CopyrightReport, receivedAt: Date) {
  const received = receivedAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
  const subject = `[Readiary] 저작권 침해 신고: ${report.workTitle}`.slice(0, 200);
  const text = `저작권 침해 신고가 접수되었어요 (${received}, 한국 시간).

신고자: ${report.name}
전자우편: ${report.email}
전화번호: ${report.phone ?? '적지 않음'}

저작물 제목: ${report.workTitle}
저작자: ${report.workAuthor ?? '적지 않음'}

침해된 위치:
${report.location}

권리를 보여 주는 내용:
${report.evidence}

요청 내용:
${report.details ?? '적지 않음'}

---
처리 순서(저작권법 제103조, 시행령 제41조~제43조)
1. 권리 소명이 있으면 지체 없이 해당 기록을 보이지 않게 한다.
2. 중단한 날부터 3일 안에 신고자와 기록을 올린 회원에게 알리고, 회원에게는 30일 안에 재개를 요구할 수 있다고 알린다.
3. 회원이 재개를 요구하면 3일 안에 확인하고, 정당하면 요구받은 날부터 7일 뒤 14일 안에 다시 보이게 하며 그 날짜를 신고자에게 미리 알린다.
이 메일에 답장하면 신고자에게 갑니다.`;
  return { subject: subject.replace(/[\r\n]/g, ' '), text };
}
