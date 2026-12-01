// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import ExcerptReader from '../ExcerptReader';
import { stubBrowser } from '../../monthly-excerpt/__tests__/fixtures';

const exportProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }));

vi.mock('@/components/shell/TopBarContext', () => ({
  useTopBar: () => {},
  TopBarActions: () => null,
}));
vi.mock('../ExportExcerptsButton', () => ({
  default: (props: Record<string, unknown>) => {
    exportProps.last = props;
    return null;
  },
}));

beforeAll(() => stubBrowser(vi.stubGlobal));
afterEach(cleanup);

const base = {
  bookTitle: '아무튼, 메모',
  author: '김지은',
  quotes: [{ id: 'q1', date: '2026-03-14', quote: '쌓이는 문장' }],
  entryDates: ['2026-03-14'],
  today: '2026-12-01',
};
const closing = { body: '첫 줄\n둘째 줄', createdAt: '2026-03-20T03:00:00.000Z' };

const section = (c: HTMLElement) => c.querySelector('section[aria-label="덮으며"]') as HTMLElement;
const colophon = (c: HTMLElement) => c.querySelector('.border-t.border-ink') as HTMLElement;

describe('발췌집의 덮으며', () => {
  it('문장 묶음 뒤, 판권 앞에 놓이고 본문 줄바꿈이 그대로다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    const sec = section(container);
    expect(sec).toBeTruthy();
    const pile = container.querySelector('[aria-label^="옮겨 적은 문장 묶음"]') as HTMLElement;
    expect(pile.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      sec.compareDocumentPosition(colophon(container)) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const body = screen.getByText(
      (_, el) => el?.textContent === '첫 줄\n둘째 줄' && el.tagName === 'P'
    );
    expect(body.className).toContain('whitespace-pre-wrap');
    expect(sec.textContent).toContain('3월 20일');
  });

  it('문장이 없는 발췌집에도 놓인다', () => {
    const { container } = render(
      h(ExcerptReader, { ...base, quotes: [], entryDates: [], closing })
    );
    expect(section(container)).toBeTruthy();
  });

  it('closing이 없거나 null이면 구역이 없다', () => {
    const none = render(h(ExcerptReader, base));
    expect(section(none.container)).toBeNull();
    cleanup();
    const nul = render(h(ExcerptReader, { ...base, closing: null }));
    expect(section(nul.container)).toBeNull();
  });

  it('내보내기 버튼에는 closing을 넘기지 않는다', () => {
    render(h(ExcerptReader, { ...base, closing }));
    expect(exportProps.last).toBeTruthy();
    expect(exportProps.last).not.toHaveProperty('closing');
  });
});
