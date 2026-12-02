// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DiaryYearList from '../DiaryYearList';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    h('a', { href, ...rest }, children as never),
}));

afterEach(cleanup);

const CLASSES = { headingClassName: 'h2-test', captionClassName: 'cap-test' };

const SHELF = [
  {
    year: 2026,
    bookCount: 7,
    sentenceCount: 132,
    covers: Array.from({ length: 5 }, (_, i) => ({ title: `책 ${i}`, coverUrl: null })),
  },
  { year: 2025, bookCount: 0, sentenceCount: 0, covers: [] },
];

describe('DiaryYearList', () => {
  it('해마다 일기장 제목과 해 링크를 차례로 그린다', () => {
    render(h(DiaryYearList, { years: SHELF, ...CLASSES }));
    expect(screen.getByRole('heading', { level: 2, name: '해마다 일기장' })).toBeTruthy();
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual([
      '2026년, 책 7권, 문장 132개',
      '2025년',
    ]);
    expect(links[0].getAttribute('href')).toBe('/profile/diary/2026');
    expect(links[1].getAttribute('href')).toBe('/profile/diary/2025');
  });

  it('표지는 다섯 권까지 놓고 나머지는 +N으로 적는다. 책이 없는 해는 숫자도 표지도 없다', () => {
    render(h(DiaryYearList, { years: SHELF, ...CLASSES }));
    const [first, second] = screen.getAllByRole('link');
    expect(first.textContent).toContain('책 7권, 문장 132개');
    expect(first.textContent).toContain('+2');
    expect(second.textContent).toBe('2025');
  });

  it('해가 없거나 읽지 못했으면 아무것도 그리지 않는다', () => {
    const empty = render(h(DiaryYearList, { years: [], ...CLASSES }));
    expect(empty.container.innerHTML).toBe('');
    const missing = render(h(DiaryYearList, { years: null, ...CLASSES }));
    expect(missing.container.innerHTML).toBe('');
  });
});
