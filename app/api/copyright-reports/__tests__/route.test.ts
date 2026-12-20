import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPORT_DAILY_LIMIT } from '@/lib/legal/copyrightReport';
import { POST } from '../route';

vi.mock('@/lib/legal/contact', () => ({ SUPPORT_EMAIL: 'help@example.com' }));

const rpc = vi.fn();
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc }) }));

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

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response('{"id":"x"}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('REPORT_EMAIL_FROM', 'Readiary <no-reply@example.com>');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.com');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('POST /api/copyright-reports', () => {
  it('다른 출처의 요청은 403이고 메일을 보내지 않는다', async () => {
    const response = await POST(post(valid(), 'https://evil.example'));
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('출처 머리글이 없어도 403이다', async () => {
    expect((await POST(post(valid(), null))).status).toBe(403);
  });

  it('빠진 칸을 알려 주고 메일을 보내지 않는다', async () => {
    const response = await POST(post({ ...valid(), evidence: '', confirm: false }));
    expect(response.status).toBe(400);
    expect((await response.json()).fields).toEqual(['evidence', 'confirm']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('숨긴 칸이 채워지면 받은 것처럼 답하고 보내지 않는다', async () => {
    const response = await POST(post({ ...valid(), website: 'spam' }));
    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('운영자 메일함으로만 보내고, 신고자 주소는 답장 주소로만 쓴다', async () => {
    const response = await POST(post(valid()));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store, max-age=0');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    const sent = JSON.parse(init.body);
    expect(sent.to).toEqual(['help@example.com']);
    expect(sent.reply_to).toBe('owner@example.com');
    expect(sent.subject).toContain('어떤 책');
    expect(sent.text).toContain('3일 안에');
  });

  it('메일 서비스가 실패하면 502이고 신고 내용을 로그에 남기지 않는다', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    const response = await POST(post(valid()));
    expect(response.status).toBe(502);
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
    expect(logged).not.toContain('owner@example.com');
  });

  it('메일을 보내기 전에 오늘 접수 한 건을 DB에서 차지한다', async () => {
    await POST(post(valid()));
    expect(rpc).toHaveBeenCalledWith('claim_copyright_report', {
      p_daily_limit: REPORT_DAILY_LIMIT,
    });
  });

  it('하루 상한을 넘으면 429로 전자우편 신고를 안내하고 보내지 않는다', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await POST(post(valid()));
    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain('전자우편');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('상한을 확인하지 못하면 보내지 않고 503이다(DB 오류·설정 누락)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'missing function' } });
    expect((await POST(post(valid()))).status).toBe(503);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    expect((await POST(post(valid()))).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('자동 제출로 보이면 상한을 쓰지 않는다', async () => {
    await POST(post({ ...valid(), elapsedMs: 10 }));
    expect(rpc).not.toHaveBeenCalled();
  });

  it('메일 설정이 없으면 503으로 전자우편 신고를 안내한다', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    const response = await POST(post(valid()));
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
