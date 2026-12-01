// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import ExcerptReader from '../ExcerptReader';
import ExcerptBooklet from '../ExcerptBooklet';
import { stubBrowser } from '../../monthly-excerpt/__tests__/fixtures';

vi.mock('@/components/shell/TopBarContext', () => ({
  useTopBar: () => {},
  TopBarActions: () => null,
}));

beforeAll(() => stubBrowser(vi.stubGlobal));
afterEach(cleanup);

const base = {
  bookTitle: '아무튼, 메모',
  author: '김지은',
  quotes: [{ id: 'q1', date: '2026-03-14', quote: '쌓이는 문장' }],
  entryDates: ['2026-03-14'],
};

const titlePageQuote = (container: HTMLElement) =>
  container.querySelectorAll('blockquote[data-cover-quote]');

describe('발췌집 표제지의 이 책의 문장', () => {
  it('coverQuote를 주면 표제지에 blockquote로 한 번 보인다', () => {
    const { container } = render(h(ExcerptReader, { ...base, coverQuote: '표지에 놓일 문장' }));
    const found = titlePageQuote(container);
    expect(found).toHaveLength(1);
    expect(within(found[0] as HTMLElement).getByText('표지에 놓일 문장')).toBeTruthy();
  });

  it('coverQuote가 없거나 null이면 blockquote를 그리지 않는다', () => {
    const none = render(h(ExcerptReader, base));
    expect(titlePageQuote(none.container)).toHaveLength(0);
    cleanup();
    const nul = render(h(ExcerptReader, { ...base, coverQuote: null }));
    expect(titlePageQuote(nul.container)).toHaveLength(0);
  });

  it('500자 문장도 LineClamp로 줄 수를 제한한다', () => {
    const { container } = render(h(ExcerptReader, { ...base, coverQuote: '가'.repeat(500) }));
    const p = titlePageQuote(container)[0].querySelector('p') as HTMLElement;
    expect(p.getAttribute('style')).toMatch(/line-clamp:\s*6/);
  });
});

describe('발췌집 내보내기 표지의 이 책의 문장', () => {
  it('coverQuote를 주면 표지 액자 안에 보인다', () => {
    render(h(ExcerptBooklet, { ...base, coverQuote: '표지에 놓일 문장' }));
    expect(screen.getByText('표지에 놓일 문장').closest('section')).toBeTruthy();
  });

  it('monthly와 함께면 그리지 않는다', () => {
    render(
      h(ExcerptBooklet, {
        ...base,
        coverQuote: '표지에 놓일 문장',
        monthly: { label: '2026년 3월', books: [{ title: '아무튼, 메모', count: 1 }] },
      })
    );
    expect(screen.queryByText('표지에 놓일 문장')).toBeNull();
  });
});
