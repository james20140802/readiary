// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toBlob = vi.hoisted(() => vi.fn(async () => new Blob(['x'], { type: 'image/png' })));
vi.mock('html-to-image', () => ({ toBlob }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TopBarProvider } from '@/components/shell/TopBarContext';
import ExcerptExportFlow from '../ExcerptExportFlow';

const SLOT = 100;
const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!;
const clientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!;

beforeEach(() => {
  toBlob.mockReset();
  toBlob.mockImplementation(async () => new Blob(['x'], { type: 'image/png' }));
  window.scrollTo = vi.fn();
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

type Props = Parameters<typeof ExcerptExportFlow>[0];
const show = (props: Partial<Props>) =>
  render(
    h(
      TopBarProvider,
      null,
      h(ExcerptExportFlow, {
        backHref: '/books/b1/excerpts',
        bookTitle: '책',
        author: null,
        quotes: [],
        entryDates: [],
        ...props,
      })
    )
  );
const many = (n: number, bookTitle?: string) =>
  Array.from({ length: n }, (_, i) => ({
    id: `${bookTitle ?? 'b'}-${i + 1}`,
    date: '2026-08-08',
    quote: `문장 ${i + 1}`,
    ...(bookTitle ? { bookTitle, bookKey: bookTitle } : {}),
  }));
const boxes = () => screen.getAllByRole('checkbox') as HTMLInputElement[];
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const images = () => screen.findAllByRole('img', { name: /발췌집 이미지/ });
const captured = () => toBlob.mock.calls.map((call) => (call as unknown as [HTMLElement])[0]);

describe('이미지', () => {
  const makeCards = (quote: string) => {
    show({ author: '저자', quotes: [{ id: 'q1', date: '2026-08-08', quote }] });
    fireEvent.click(button('이미지 만들기'));
    return images();
  };

  it('카드로 먼저 만든다 — 들어가는 문장은 표지·문장·판권 세 장이다', async () => {
    expect(await makeCards('짧은 문장')).toHaveLength(3);
    expect(button('카드로 나누어').getAttribute('aria-pressed')).toBe('true');
  });

  it('긴 문장은 4:5를 지키며 다음 카드로 이어 찍는다', async () => {
    expect(await makeCards('가'.repeat(250))).toHaveLength(5);
    const sizes = new Set(captured().map((el) => `${el.style.width}x${el.style.height}`));
    expect([...sizes]).toEqual(['540pxx675px']);
    const parts = captured().filter((el) => el.querySelector('blockquote'));
    expect(parts.map((el) => el.querySelector('blockquote')?.className).join()).not.toContain(
      'line-clamp'
    );
    expect(parts.map((el) => el.textContent).join()).toContain('1 · 3/3');
  });

  it('형식을 바꿨다 돌아오면 다시 만들지 않는다', async () => {
    await makeCards('짧은 문장');
    fireEvent.click(button('한 장으로'));
    expect(await images()).toHaveLength(1);
    const count = toBlob.mock.calls.length;
    fireEvent.click(button('카드로 나누어'));
    expect(await images()).toHaveLength(3);
    expect(toBlob).toHaveBeenCalledTimes(count);
  });

  it('실패하면 그 자리에서 알리고 다시 시도할 수 있다', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    toBlob.mockRejectedValueOnce(new Error('x'));
    show({ quotes: many(1) });
    fireEvent.click(button('이미지 만들기'));
    expect((await screen.findByRole('alert')).textContent).toContain('이미지를 만들지 못했어요');
    expect(button('저장').disabled).toBe(true);
    fireEvent.click(button('다시 시도'));
    expect(await images()).toHaveLength(3);
    expect(button('저장').disabled).toBe(false);
    log.mockRestore();
  });

  it('만드는 동안 다시 고르기로 돌아가면 남은 장을 찍지 않는다', async () => {
    let finish: (b: Blob) => void = () => {};
    toBlob.mockImplementationOnce(() => new Promise<Blob>((r) => (finish = r)));
    show({ quotes: many(3) });
    fireEvent.click(button('이미지 만들기'));
    await waitFor(() => expect(toBlob).toHaveBeenCalledTimes(1));
    fireEvent.click(button('다시 고르기'));
    finish(new Blob(['x']));
    await new Promise((r) => setTimeout(r, 20));
    expect(toBlob).toHaveBeenCalledTimes(1);
    expect(boxes()).toHaveLength(3);
  });
});

describe('고르기', () => {
  it('한 책의 문장이 5개를 넘으면 앞 5개만 골라 두고, 6번째는 까닭과 함께 막는다', async () => {
    show({ quotes: many(7) });
    expect(screen.getByText(/5문장까지 이미지로 내보낼 수 있어요/)).toBeTruthy();
    expect(boxes().filter((b) => b.checked)).toHaveLength(5);
    expect(boxes()[5].disabled).toBe(true);
    expect(screen.getAllByText(/이 책은 5문장을 다 골랐어요/)).toHaveLength(2);
    // 하나를 빼면 다른 문장을 고를 수 있다
    fireEvent.click(boxes()[0]);
    expect(boxes()[5].disabled).toBe(false);
    fireEvent.click(boxes()[5]);
    fireEvent.click(button('이미지 만들기'));
    // 표지 + 문장 5장 + 판권
    expect(await images()).toHaveLength(7);
  });

  it('5개 이하여도 뺄 수 있고, 하나도 없으면 만들 수 없다', () => {
    show({ quotes: many(2) });
    expect(boxes().every((b) => b.checked && !b.disabled)).toBe(true);
    fireEvent.click(boxes()[0]);
    expect(button('고른 문장 1')).toBeTruthy();
    fireEvent.click(boxes()[1]);
    expect(button('이미지 만들기').disabled).toBe(true);
  });

  it('돌아와도 고른 문장이 남고, 바꾸면 이미지를 새로 만든다', async () => {
    show({ quotes: many(3) });
    fireEvent.click(boxes()[0]);
    fireEvent.click(button('이미지 만들기'));
    expect(await images()).toHaveLength(4);
    fireEvent.click(button('다시 고르기'));
    expect(boxes().map((b) => b.checked)).toEqual([false, true, true]);
    fireEvent.click(boxes()[1]);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(4);
    fireEvent.click(button('이미지 만들기'));
    expect(await images()).toHaveLength(3);
  });

  it('고른 문장만 볼 때 해제한 줄은 남아 있어 되돌릴 수 있다', () => {
    show({ quotes: many(7) });
    fireEvent.click(button('고른 문장 5'));
    expect(boxes()).toHaveLength(5);
    fireEvent.click(boxes()[0]);
    expect(boxes()).toHaveLength(5);
    fireEvent.click(button('전체 문장 보기'));
    expect(boxes()).toHaveLength(7);
  });

  it('달의 발췌집은 책마다 따로 세고 책으로 좁힌다', () => {
    show({
      bookTitle: '12월',
      quotes: [...many(3, '가'), ...many(4, '나')],
      monthly: { label: '12월', books: [] },
    });
    expect(screen.queryByText(/저작권/)).toBeNull();
    expect(boxes().every((b) => b.checked)).toBe(true);
    fireEvent.click(button(/^나/));
    expect(boxes()).toHaveLength(4);
  });

  it('책이 하나면 좁히는 칩이 없다', () => {
    show({ quotes: many(3) });
    expect(screen.queryByRole('group', { name: '책으로 좁히기' })).toBeNull();
  });

  it('비공개 문장을 골랐을 때만 알린다', () => {
    show({ quotes: many(2).map((q, i) => ({ ...q, isPrivate: i === 0 })) });
    expect(screen.getByText('비공개 문장이 포함돼요')).toBeTruthy();
    fireEvent.click(boxes()[0]);
    expect(screen.queryByText('비공개 문장이 포함돼요')).toBeNull();
  });
});

describe('표지', () => {
  it('고른 표지 문장은 싣고, 고르지 않은 것은 싣지 않는다', async () => {
    show({ quotes: many(6), coverQuote: '문장 1' });
    fireEvent.click(button('이미지 만들기'));
    await images();
    expect(captured()[0].textContent).toContain('문장 1');
    cleanup();
    toBlob.mockClear();
    show({ quotes: many(6), coverQuote: '문장 6' });
    fireEvent.click(button('이미지 만들기'));
    await images();
    expect(captured()[0].textContent).not.toContain('문장 6');
  });

  it('고른 문장으로 달의 표지 책별 수를 다시 센다', async () => {
    const booksFor = vi.fn(() => [{ title: '가', count: 5 }]);
    show({
      bookTitle: '12월',
      quotes: many(6, '가'),
      monthly: { label: '12월', books: [{ title: '가', count: 6 }], booksFor },
    });
    fireEvent.click(button('이미지 만들기'));
    await images();
    expect(booksFor).toHaveBeenCalledWith(['가-1', '가-2', '가-3', '가-4', '가-5']);
  });
});
