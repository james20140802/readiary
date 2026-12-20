import { SUPPORT_EMAIL } from '@/lib/legal/contact';
import { parseCopyrightReport, reportEmail } from '@/lib/legal/copyrightReport';

const HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
};

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: HEADERS });
}

/**
 * 저작권 침해 신고 접수 — 로그인 없이 받는다. 운영자 메일함으로 보내기만 하고 DB에 저장하지 않는다.
 * 다른 사이트의 폼이 대신 보내지 못하게 같은 출처만 받고, 사람에게 보이지 않는 빈칸과 최소 작성 시간으로 자동 제출을 거른다.
 */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin)
    return reply({ error: '이 화면에서만 신고할 수 있어요.' }, 403);

  const raw = await request.text();
  if (raw.length > 12_000) return reply({ error: '내용이 너무 길어요.' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: '신고 내용을 읽지 못했어요.' }, 400);
  }

  const parsed = parseCopyrightReport(body);
  // 봇에게는 실패 이유를 알려 주지 않는다 — 받은 것처럼 답하고 아무것도 보내지 않는다
  if (!parsed.ok && parsed.reason === 'bot') return reply({ ok: true });
  if (!parsed.ok) return reply({ error: '빠진 칸을 채워 주세요.', fields: parsed.fields }, 400);

  const key = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_EMAIL_FROM ?? process.env.EMAIL_MARKETING_FROM;
  if (!key || !from || !SUPPORT_EMAIL)
    return reply({ error: '지금은 폼으로 신고할 수 없어요. 아래 전자우편으로 보내 주세요.' }, 503);

  const { subject, text } = reportEmail(parsed.report, new Date());
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [SUPPORT_EMAIL],
        reply_to: parsed.report.email,
        subject,
        text,
      }),
    });
    if (!response.ok) throw new Error('send failed');
  } catch {
    // 신고 내용과 신고자 정보는 로그에 남기지 않는다
    console.error('copyright report delivery failed');
    return reply(
      { error: '신고를 보내지 못했어요. 잠시 뒤 다시 보내거나 아래 전자우편으로 보내 주세요.' },
      502
    );
  }
  return reply({ ok: true });
}
