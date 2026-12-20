// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toBlob = vi.hoisted(() => vi.fn(async () => new Blob(['x'], { type: 'image/png' })));
vi.mock('html-to-image', () => ({ toBlob }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ExportExcerptsButton from '../ExportExcerptsButton';

const SLOT = 100;
const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!;
const clientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!;

beforeEach(() => {
  toBlob.mockClear();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  URL.createObjectURL = vi.fn(() => 'blob:card');
  URL.revokeObjectURL = vi.fn();
  // 글자 하나가 1px인 칸으로 꾸민다
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === 'BLOCKQUOTE' ? (this.textContent ?? '').length : 0;
    },
  });
  Object.defineProperty(Element.prototype, 'clientHeight', {
    configurable: true,
    get(this: Element) {
      return this.hasAttribute('data-card-slot') ? SLOT : 0;
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', offsetHeight);
  Object.defineProperty(Element.prototype, 'clientHeight', clientHeight);
});

const makeCards = async (quote: string) => {
  render(
    h(ExportExcerptsButton, {
      bookTitle: '책',
      author: '저자',
      quotes: [{ id: 'q1', date: '2026-08-08', quote }],
      entryDates: ['2026-08-08'],
    })
  );
  fireEvent.click(screen.getByRole('button', { name: '이미지로 내보내기' }));
  fireEvent.click(screen.getByRole('button', { name: /카드로 나누어/ }));
  return screen.findAllByRole('img', { name: /발췌집 이미지/ });
};

describe('ExportExcerptsButton 카드', () => {
  it('들어가는 문장은 표지·문장·판권 세 장이다', async () => {
    expect(await makeCards('짧은 문장')).toHaveLength(3);
  });

  it('긴 문장은 4:5를 지키며 다음 카드로 이어 찍는다', async () => {
    const images = await makeCards('가'.repeat(250));
    expect(images).toHaveLength(5);
    await waitFor(() => expect(toBlob).toHaveBeenCalled());
    const captured = toBlob.mock.calls.map((call) => (call as unknown as [HTMLElement])[0]);
    const sizes = new Set(captured.map((el) => `${el.style.width}x${el.style.height}`));
    expect([...sizes]).toEqual(['540pxx675px']);
    const parts = captured.filter((el) => el.querySelector('blockquote'));
    expect(parts.map((el) => el.querySelector('blockquote')?.className).join()).not.toContain(
      'line-clamp'
    );
    expect(parts.map((el) => el.textContent).join()).toContain('1 · 3/3');
  });
});

describe('ExportExcerptsButton 문장 수 제한', () => {
  const many = (n: number, bookTitle?: string) =>
    Array.from({ length: n }, (_, i) => ({
      id: `${bookTitle ?? 'b'}-${i + 1}`,
      date: '2026-08-08',
      quote: `문장 ${i + 1}`,
      ...(bookTitle ? { bookTitle } : {}),
    }));

  it('한 책의 문장이 5개를 넘으면 앞 5개만 골라 두고, 6번째는 고를 수 없다', async () => {
    render(
      h(ExportExcerptsButton, {
        bookTitle: '책',
        author: null,
        quotes: many(7),
        entryDates: [],
      })
    );
    fireEvent.click(screen.getByRole('button', { name: '이미지로 내보내기' }));
    expect(screen.getByText(/5문장까지 이미지로 내보낼 수 있어요/)).toBeTruthy();
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.filter((b) => b.checked)).toHaveLength(5);
    expect(boxes[5].disabled).toBe(true);
    // 하나를 빼면 다른 문장을 고를 수 있다
    fireEvent.click(boxes[0]);
    expect((screen.getAllByRole('checkbox')[5] as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(screen.getAllByRole('checkbox')[5]);
    fireEvent.click(screen.getByRole('button', { name: /카드로 나누어/ }));
    // 표지 + 문장 5장 + 판권
    expect(await screen.findAllByRole('img', { name: /발췌집 이미지/ })).toHaveLength(7);
  });

  it('5개 이하면 고르는 칸 없이 그대로 내보낸다', () => {
    render(
      h(ExportExcerptsButton, { bookTitle: '책', author: null, quotes: many(5), entryDates: [] })
    );
    fireEvent.click(screen.getByRole('button', { name: '이미지로 내보내기' }));
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('달의 발췌집은 책마다 따로 센다', () => {
    render(
      h(ExportExcerptsButton, {
        bookTitle: '12월',
        author: null,
        quotes: [...many(3, '가'), ...many(3, '나')],
        entryDates: [],
        monthly: { label: '12월', books: [] },
      })
    );
    fireEvent.click(screen.getByRole('button', { name: '이미지로 내보내기' }));
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });
});

describe('ExportExcerptsButton 제한과 표지', () => {
  const quotes = Array.from({ length: 6 }, (_, i) => ({
    id: `q${i + 1}`,
    date: '2026-08-08',
    quote: `문장 ${i + 1}`,
  }));

  it('고르지 않은 문장은 표지에도 싣지 않는다', async () => {
    render(
      h(ExportExcerptsButton, {
        bookTitle: '책',
        author: null,
        quotes,
        entryDates: [],
        coverQuote: '문장 6',
      })
    );
    fireEvent.click(screen.getByRole('button', { name: '이미지로 내보내기' }));
    fireEvent.click(screen.getByRole('button', { name: /카드로 나누어/ }));
    await screen.findAllByRole('img', { name: /발췌집 이미지/ });
    expect(document.body.textContent).not.toContain('문장 6');
  });

  it('고른 문장으로 달의 표지 책별 수를 다시 센다', () => {
    const booksFor = vi.fn(() => [{ title: '가', count: 5 }]);
    render(
      h(ExportExcerptsButton, {
        bookTitle: '12월',
        author: null,
        quotes: quotes.map((q) => ({ ...q, bookTitle: '가', bookKey: 'a' })),
        entryDates: [],
        monthly: { label: '12월', books: [{ title: '가', count: 6 }], booksFor },
      })
    );
    fireEvent.click(screen.getByRole('button', { name: '이미지로 내보내기' }));
    expect(booksFor).toHaveBeenCalledWith(['q1', 'q2', 'q3', 'q4', 'q5']);
  });
});
