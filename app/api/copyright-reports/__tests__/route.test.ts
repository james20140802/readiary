import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPORT_DAILY_LIMIT } from '@/lib/legal/copyrightReport';

vi.mock('@/lib/legal/contact', () => ({ SUPPORT_EMAIL: 'help@example.com' }));

const rpc = vi.fn();
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc }) }));

import { POST } from '../route';

const ORIGIN = 'http://localhost';
const fetchMock = vi.fn();

const valid = () => ({
  name: '권리자',
  email: 'owner@example.com',
  phone: '',
  workTitle: '어떤 책',
  workAuthor: '',
  location: 'http://localhost/share/e/abc',
  evidence: '저작자로 이름이 실린 책입니다.',
  details: '',
  confirm: true,
  website: '',
  elapsedMs: 60_000,
});

const post = (body: unknown, origin: string | null = ORIGIN) =>
  new Request(`${ORIGIN}/api/copyright-reports`, {
    method: 'POST',
    headers: origin ? { origin } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** rpc 이름별 응답 — 기본은 저장 성공, 오늘 첫 알림(2건) */
function rpcReturns(map: Record<string, { data: unknown; error: unknown }>) {
  rpc.mockImplementation(async (name: string) => map[name] ?? { data: null, error: null });
}

beforeEach(() => {
  // 신고 폼은 개인정보처리방침 개정판 시행일(12월 29일)부터 연다
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-29T09:00:00+09:00'));
  fetchMock.mockReset().mockResolvedValue(new Response('{"id":"x"}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('REPORT_EMAIL_FROM', 'Readiary <no-reply@example.com>');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.com');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  rpc.mockReset();
  rpcReturns({
    submit_copyright_report: { data: 'ok', error: null },
    claim_copyright_notice: { data: [{ notice_day: '2026-12-20', report_count: 2 }], error: null },
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('POST /api/copyright-reports', () => {
  it('다른 출처의 요청은 403이고 아무것도 남기지 않는다', async () => {
    const response = await POST(post(valid(), 'https://evil.example'));
    expect(response.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('개인정보처리방침 시행일 전에는 받지 않고 전자우편으로 안내한다', async () => {
    vi.setSystemTime(new Date('2026-12-28T23:59:00+09:00'));
    const response = await POST(post(valid()));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('전자우편');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('출처 머리글이 없어도 403이다', async () => {
    expect((await POST(post(valid(), null))).status).toBe(403);
  });

  it('빠진 칸을 알려 주고 저장하지 않는다', async () => {
    const response = await POST(post({ ...valid(), evidence: '', confirm: false }));
    expect(response.status).toBe(400);
    expect((await response.json()).fields).toEqual(['evidence', 'confirm']);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('숨긴 칸이 채워지거나 너무 빨리 오면 받은 것처럼 답하고 저장하지 않는다', async () => {
    expect((await POST(post({ ...valid(), website: 'spam' }))).status).toBe(200);
    expect((await POST(post({ ...valid(), elapsedMs: 10 }))).status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('신고를 DB에 저장하고, 알림 메일에는 건수만 넣는다', async () => {
    const response = await POST(post(valid()));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store, max-age=0');
    expect(rpc).toHaveBeenCalledWith(
      'submit_copyright_report',
      expect.objectContaining({
        p_name: '권리자',
        p_email: 'owner@example.com',
        p_phone: null,
        p_work_title: '어떤 책',
        p_daily_limit: REPORT_DAILY_LIMIT,
      })
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    const sent = JSON.parse(init.body);
    expect(sent.to).toEqual(['help@example.com']);
    expect(sent.reply_to).toBeUndefined();
    expect(sent.subject).toBe('[Readiary] 새 저작권 침해 신고 2건');
    expect(JSON.stringify(sent)).not.toContain('owner@example.com');
    expect(JSON.stringify(sent)).not.toContain('어떤 책');
    expect(rpc).toHaveBeenCalledWith('confirm_copyright_notice', { p_day: '2026-12-20' });
  });

  it('오늘 이미 알렸으면 메일을 보내지 않는다', async () => {
    rpcReturns({
      submit_copyright_report: { data: 'ok', error: null },
      claim_copyright_notice: { data: [], error: null },
    });
    expect((await POST(post(valid()))).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('알림 메일이 실패하면 알림을 되돌리고, 신고는 받은 것으로 답한다', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    const response = await POST(post(valid()));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('release_copyright_notice', { p_day: '2026-12-20' });
    expect(rpc).not.toHaveBeenCalledWith('confirm_copyright_notice', expect.anything());
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
    expect(logged).not.toContain('owner@example.com');
  });

  it('하루 상한을 넘으면 429로 전자우편 신고를 안내한다', async () => {
    rpcReturns({ submit_copyright_report: { data: 'full', error: null } });
    const response = await POST(post(valid()));
    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain('전자우편');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('저장에 실패하면 503이고 신고 내용을 로그에 남기지 않는다', async () => {
    rpcReturns({ submit_copyright_report: { data: null, error: { message: 'x' } } });
    expect((await POST(post(valid()))).status).toBe(503);
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
    expect(logged).not.toContain('owner@example.com');
  });

  it('알림 메일이나 DB 설정이 없으면 받지 않고 503으로 전자우편 신고를 안내한다', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    expect((await POST(post(valid()))).status).toBe(503);
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    expect((await POST(post(valid()))).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });
});
