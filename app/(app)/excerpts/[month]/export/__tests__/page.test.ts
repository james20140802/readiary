import { describe, expect, it, vi } from 'vitest';

const fetchMyMonthlyExcerpt = vi.fn();
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock('@/lib/monthly-excerpt/server', () => ({ fetchMyMonthlyExcerpt }));
vi.mock('@/components/monthly-excerpt/MonthlyExcerptExport', () => ({ default: () => null }));

const { default: Page } = await import('../page');
const open = (month: string) => Page({ params: Promise.resolve({ month }) });

describe('달의 발췌집 내보내기 페이지', () => {
  it('형식이 틀린 달은 404, 조회도 안 한다', async () => {
    await expect(open('2026-13')).rejects.toThrow('NOT_FOUND');
    expect(fetchMyMonthlyExcerpt).not.toHaveBeenCalled();
  });
  it('아직 엮지 않았으면 엮기로 보낸다', async () => {
    fetchMyMonthlyExcerpt.mockResolvedValue(null);
    await expect(open('2026-03')).rejects.toThrow('REDIRECT /excerpts/2026-03/compose');
  });
  it('엮은 문장을 넘긴다', async () => {
    fetchMyMonthlyExcerpt.mockResolvedValue({ items: [{ entryId: 'e1' }] });
    const el = (await open('2026-03')) as unknown as { props: Record<string, unknown> };
    expect(el.props).toEqual({ month: '2026-03', items: [{ entryId: 'e1' }] });
  });
});
