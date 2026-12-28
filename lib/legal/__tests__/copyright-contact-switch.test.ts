import { describe, expect, it, vi } from 'vitest';

// 전용 주소를 정한 뒤를 흉내 낸다 — 실제 주소는 아직 정하지 않았다(lib/legal/contact.ts)
vi.mock('@/lib/legal/contact', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/legal/contact')>();
  return {
    ...actual,
    supportEmailAt: (now: number, current: string | null) =>
      actual.supportEmailAt(now, current, 'dedicated@readiary.test'),
  };
});

import { copyrightAgent, copyrightNotice } from '@/lib/legal/copyright';
import { READIARY_SUPPORT_EMAIL_FROM } from '@/lib/legal/contact';

const ENV = { NEXT_PUBLIC_SUPPORT_EMAIL: 'now@example.com' } as unknown as NodeJS.ProcessEnv;

describe('/copyright 수령인 전자우편 — 다른 화면처럼 2027년 1월 5일 0시(KST)부터 전용 주소', () => {
  const from = Date.parse(READIARY_SUPPORT_EMAIL_FROM);

  it('시행 전에는 운영 env의 지금 주소를 보인다', () => {
    expect(copyrightAgent(ENV, from - 1).email).toBe('now@example.com');
  });

  it('시행 시각부터는 env에 지금 주소가 있어도 전용 주소를 보인다', () => {
    const agent = copyrightAgent(ENV, from);
    expect(agent.email).toBe('dedicated@readiary.test');
    expect(copyrightNotice(agent)).toContain('전자우편: dedicated@readiary.test');
    expect(copyrightNotice(agent)).not.toContain('now@example.com');
  });
});
