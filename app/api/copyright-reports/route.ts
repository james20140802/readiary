import { copyrightAdmin, noticeConfig, sendCopyrightNotice } from '@/lib/legal/copyrightNotice';
import {
  parseCopyrightReport,
  REPORT_DAILY_LIMIT,
  reportFormOpen,
} from '@/lib/legal/copyrightReport';

const HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
};

const EMAIL_INSTEAD = '아래 전자우편으로 보내 주세요.';

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: HEADERS });
}

/**
 * 저작권 침해 신고 접수 — 로그인 없이 받는다. 신고는 DB(`copyright_reports`)에 보관하고,
 * 운영자에게는 새 신고가 있다는 알림 메일만 하루 한 통까지 보낸다(내용은 메일에 넣지 않는다).
 * 다른 사이트의 폼이 대신 보내지 못하게 같은 출처만 받고, 사람에게 보이지 않는 빈칸과 최소 작성 시간으로 자동 제출을 거른다.
 * 그래도 직접 요청을 만들어 보낼 수 있으므로, 하루 접수 수 상한(`REPORT_DAILY_LIMIT`)을 DB에서 센다.
 */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin)
    return reply({ error: '이 화면에서만 신고할 수 있어요.' }, 403);

  // 개인정보처리방침에 신고 정보 처리가 적히는 날 전에는 폼으로 받지 않는다
  if (!reportFormOpen())
    return reply({ error: `신고 폼은 아직 열리지 않았어요. ${EMAIL_INSTEAD}` }, 503);

  const raw = await request.text();
  if (raw.length > 12_000) return reply({ error: '내용이 너무 길어요.' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: '신고 내용을 읽지 못했어요.' }, 400);
  }

  const parsed = parseCopyrightReport(body);
  // 봇에게는 실패 이유를 알려 주지 않는다 — 받은 것처럼 답하고 아무것도 남기지 않는다
  if (!parsed.ok && parsed.reason === 'bot') return reply({ ok: true });
  if (!parsed.ok) return reply({ error: '빠진 칸을 채워 주세요.', fields: parsed.fields }, 400);

  // 알림을 보낼 수 없으면 운영자가 신고를 모른 채 쌓이므로 폼으로 받지 않는다
  const db = copyrightAdmin();
  if (!db || !noticeConfig())
    return reply({ error: `지금은 폼으로 신고할 수 없어요. ${EMAIL_INSTEAD}` }, 503);

  const r = parsed.report;
  const { data, error } = await db.rpc('submit_copyright_report', {
    p_name: r.name,
    p_email: r.email,
    p_phone: r.phone,
    p_work_title: r.workTitle,
    p_work_author: r.workAuthor,
    p_location: r.location,
    p_evidence: r.evidence,
    p_details: r.details,
    p_daily_limit: REPORT_DAILY_LIMIT,
  });
  if (error) {
    // 신고 내용과 신고자 정보는 로그에 남기지 않는다
    console.error('copyright report save failed');
    return reply({ error: `신고를 받지 못했어요. 잠시 뒤 다시 보내거나 ${EMAIL_INSTEAD}` }, 503);
  }
  if (data === 'full')
    return reply({ error: `오늘은 폼으로 받을 수 있는 신고가 다 찼어요. ${EMAIL_INSTEAD}` }, 429);

  // 신고는 이미 저장됐다. 알림을 보내지 못해도 매일 도는 정기 작업이 다시 보낸다.
  const notice = await sendCopyrightNotice(db).catch(() => 'failed' as const);
  if (notice === 'failed') console.error('copyright report notice failed');
  return reply({ ok: true });
}
