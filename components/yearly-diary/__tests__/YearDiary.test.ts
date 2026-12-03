// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DiaryYear } from '@/lib/yearly-diary/types';
import YearDiary from '../YearDiary';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    h('a', { href, ...rest }, children as never),
}));

afterEach(cleanup);

const DIARY: DiaryYear = {
  year: 2026,
  bookCount: 2,
  sentenceCount: 132,
  finished: [
    {
      userBookId: 'ub1',
      bookId: 'b1',
      title: '소년이 온다',
      author: '한강',
      finishedOn: '2026-04-02',
      month: 4,
      sentence: '당신이 죽은 뒤 장례를 치르지 못해',
      closing: '읽는 내내 숨이 막혔다',
      closingMore: true,
    },
    {
      userBookId: 'ub2',
      bookId: 'b2',
      title: '오래된 책',
      author: null,
      finishedOn: null,
      month: 6,
      sentence: null,
      closing: null,
      closingMore: false,
    },
  ],
  reading: [
    { userBookId: 'ub3', bookId: 'b3', title: '토지 1', sentenceCount: 9 },
    { userBookId: 'ub4', bookId: 'b4', title: '채식주의자', sentenceCount: 0 },
  ],
};

const YEARS = [2027, 2026, 2025];

function renderDiary(diary: DiaryYear = DIARY, years = YEARS, today = '2026-12-02') {
  return render(h(YearDiary, { diary, years, today }));
}

describe('YearDiary', () => {
  it('해와 숫자 한 줄을 보인다', () => {
    renderDiary();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2026');
    expect(screen.getByText('책 2권, 문장 132개')).toBeTruthy();
  });

  it('완독 줄은 여백에 날짜를 두고 줄 전체가 책 상세 링크다', () => {
    renderDiary();
    const lis = document.querySelectorAll('ol > li');
    expect(lis.length).toBe(2);
    expect(within(lis[0] as HTMLElement).getByText('4월')).toBeTruthy();
    expect(within(lis[0] as HTMLElement).getByText('2일')).toBeTruthy();
    expect(within(lis[1] as HTMLElement).getByText('6월')).toBeTruthy();
    expect(lis[0].querySelector('a')?.getAttribute('href')).toBe('/books/b1');
    expect(lis[1].querySelector('a')?.getAttribute('href')).toBe('/books/b2');
  });

  it('첫 줄에는 문장과 책 후기가 있고 후기는 …로 끝난다', () => {
    renderDiary();
    const first = within(document.querySelectorAll('ol > li')[0] as HTMLElement);
    expect(first.getByText(/『소년이 온다』/)).toBeTruthy();
    expect(first.getByText('한강')).toBeTruthy();
    expect(first.getByText(/당신이 죽은 뒤/).textContent?.startsWith('“')).toBe(true);
    const closing = first.getByText(/^책 후기 — /);
    expect(closing.textContent?.endsWith('…')).toBe(true);
  });

  it('줄임은 line-clamp만 쓰고 block을 같이 쓰지 않는다', () => {
    renderDiary();
    const first = within(document.querySelectorAll('ol > li')[0] as HTMLElement);
    for (const el of [first.getByText(/당신이 죽은 뒤/), first.getByText(/^책 후기 — /)]) {
      expect(el.className).toMatch(/line-clamp-\d/);
      expect(el.className.split(/\s+/)).not.toContain('block');
    }
  });

  it('문장과 후기가 없는 줄에는 따옴표도 책 후기도 없다', () => {
    renderDiary();
    const second = document.querySelectorAll('ol > li')[1] as HTMLElement;
    expect(second.textContent).not.toContain('책 후기');
    expect(second.textContent).not.toContain('“');
  });

  it('읽고 있는 책 구역은 제목과 문장 수를 보이고 0개는 적지 않는다', () => {
    renderDiary();
    expect(screen.getByText('읽고 있는 책')).toBeTruthy();
    expect(screen.getByText(/문장 9개/)).toBeTruthy();
    expect(screen.queryByText(/문장 0개/)).toBeNull();
    const lis = document.querySelectorAll('ul > li');
    expect(lis.length).toBe(2);
    expect(lis[0].querySelector('a')?.getAttribute('href')).toBe('/books/b3');
  });

  it('읽고 있는 책의 긴 제목은 제 칸에서 줄바꿈하고 문장 수를 밀어내지 않는다', () => {
    renderDiary();
    const row = document.querySelector('ul > li a') as HTMLElement;
    const [title, count] = Array.from(row.querySelectorAll('span[data-skeleton]')).filter(
      (el) => !el.closest('[data-skeleton-surface]')
    );
    expect(title.className.split(/\s+/)).toContain('min-w-0');
    expect(count.className.split(/\s+/)).toContain('shrink-0');
  });

  it('올해가 아니면 이 해에 읽던 책이다', () => {
    renderDiary(DIARY, YEARS, '2027-01-05');
    expect(screen.getByText('이 해에 읽던 책')).toBeTruthy();
    expect(screen.queryByText('읽고 있는 책')).toBeNull();
  });

  it('읽은 책이 없으면 구역을 그리지 않고, 완독이 없으면 ol이 없다', () => {
    renderDiary({ ...DIARY, reading: [] });
    expect(screen.queryByText('읽고 있는 책')).toBeNull();
    expect(screen.queryByText('이 해에 읽던 책')).toBeNull();
    cleanup();
    renderDiary({ ...DIARY, finished: [] });
    expect(document.querySelector('ol')).toBeNull();
    expect(screen.getByText('읽고 있는 책')).toBeTruthy();
  });

  it('이전·다음 해 링크를 다른 해 nav에 둔다', () => {
    renderDiary();
    const nav = screen.getByRole('navigation', { name: '다른 해' });
    expect(within(nav).getByRole('link', { name: '2025년' }).getAttribute('href')).toBe(
      '/profile/diary/2025'
    );
    expect(within(nav).getByRole('link', { name: '2027년' }).getAttribute('href')).toBe(
      '/profile/diary/2027'
    );
  });

  it('이웃 해가 없으면 링크를 그리지 않는다', () => {
    renderDiary(DIARY, [2026]);
    const nav = screen.queryByRole('navigation', { name: '다른 해' });
    expect(nav ? within(nav).queryAllByRole('link').length : 0).toBe(0);
  });

  it('빈 해는 안내와 프로필 링크만 그리고 이웃 해는 그린다', () => {
    renderDiary({ year: 2026, bookCount: 0, sentenceCount: 0, finished: [], reading: [] });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2026');
    expect(screen.getByText('이 해에는 남긴 기록이 없어요')).toBeTruthy();
    const back = screen.getByRole('link', { name: '프로필로 돌아가기' });
    expect(back.getAttribute('href')).toBe('/profile');
    expect(screen.queryByText(/책 0권/)).toBeNull();
    expect(document.querySelector('ol')).toBeNull();
    expect(screen.getByRole('link', { name: '2027년' })).toBeTruthy();
  });
});
