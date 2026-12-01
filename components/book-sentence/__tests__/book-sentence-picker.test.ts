// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OwnBookSentence } from '@/lib/book-sentence/types';

const { default: BookSentencePicker } = await import('../BookSentencePicker');

const entries = [
  {
    id: 'e3',
    date: '2026-11-20',
    fromPage: 120,
    toPage: 124,
    quote: '세 번째 문장',
    note: null,
    isPrivate: false,
  },
  {
    id: 'n1',
    date: '2026-11-01',
    fromPage: null,
    toPage: null,
    quote: '   ',
    note: '생각만 남긴 기록',
    isPrivate: false,
  },
  {
    id: 'e2',
    date: '2026-10-02',
    fromPage: 91,
    toPage: 91,
    quote: '두 번째 문장',
    note: '곁들인 생각',
    isPrivate: true,
  },
  {
    id: 'e1',
    date: '2026-09-01',
    fromPage: null,
    toPage: null,
    quote: '첫 문장',
    note: null,
    isPrivate: false,
  },
];

const own = (entryId: string | null, source: OwnBookSentence['source']): OwnBookSentence => ({
  mode: 'own',
  entryId,
  source,
  friendFallback: null,
});

const onPick = vi.fn();
const onAuto = vi.fn();
const onCancel = vi.fn();
const show = (over: Record<string, unknown> = {}) =>
  render(
    h(BookSentencePicker, {
      entries,
      current: own('e2', 'picked'),
      busy: false,
      onPick,
      onAuto,
      onCancel,
      ...over,
    })
  );
const radio = (text: string) =>
  screen.getAllByRole('radio').find((r) => r.textContent?.includes(text)) as HTMLButtonElement;

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('BookSentencePicker', () => {
  it('안내와 취소를 보인다', () => {
    show();
    expect(screen.getByText('이 책의 문장을 골라 주세요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
  });

  it('문장이 있는 기록만 하나의 radiogroup 안의 radio이고, 생각만 있는 기록은 흐리게 보인다', () => {
    show();
    const group = screen.getByRole('radiogroup', { name: '이 책의 문장' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual([
      expect.stringContaining('세 번째 문장'),
      expect.stringContaining('두 번째 문장'),
      expect.stringContaining('첫 문장'),
    ]);
    const note = screen.getByText('생각만 남긴 기록');
    expect(note.closest('[role="radio"]')).toBeNull();
    expect(note.closest('.text-ink-faint')).toBeTruthy();
  });

  it('지금 문장의 radio가 선택돼 있고 그 옆에 고른 문장인지 자동인지 보인다', () => {
    show();
    expect(radio('두 번째 문장').getAttribute('aria-checked')).toBe('true');
    expect(radio('세 번째 문장').getAttribute('aria-checked')).toBe('false');
    expect(within(radio('두 번째 문장')).getByText('내가 고른 문장')).toBeTruthy();
    cleanup();
    show({ current: own('e3', 'auto') });
    expect(radio('세 번째 문장').getAttribute('aria-checked')).toBe('true');
    expect(within(radio('세 번째 문장')).getByText('자동으로 놓인 문장')).toBeTruthy();
    expect(screen.queryByText('내가 고른 문장')).toBeNull();
  });

  it('나만 보기 문장에는 나만 보기가 붙는다', () => {
    show();
    expect(within(radio('두 번째 문장')).getByText('나만 보기')).toBeTruthy();
    expect(within(radio('세 번째 문장')).queryByText('나만 보기')).toBeNull();
  });

  it.each([
    ['other', '나만 보여요 · 친구에게는 다른 문장이 보여요'],
    ['none', '나만 보여요'],
  ] as const)(
    '고른 문장이 나만 보기라 friendFallback이 %s이면 그 안내가 나만 보기를 대신한다',
    (fallback, text) => {
      show({ current: { ...own('e2', 'picked'), friendFallback: fallback } });
      const row = within(radio('두 번째 문장'));
      expect(row.getByText(text)).toBeTruthy();
      expect(row.queryByText('나만 보기')).toBeNull();
    }
  );

  it('고르지 않은 나만 보기 문장은 friendFallback이 있어도 나만 보기 그대로다', () => {
    show({ current: { ...own('e1', 'picked'), friendFallback: 'other' } });
    expect(within(radio('두 번째 문장')).getByText('나만 보기')).toBeTruthy();
    expect(within(radio('두 번째 문장')).queryByText(/나만 보여요/)).toBeNull();
  });

  it('누르면 그 기록을 고른다 — 이미 고른 문장도, 자동으로 놓인 문장도', () => {
    show();
    fireEvent.click(radio('세 번째 문장'));
    expect(onPick).toHaveBeenLastCalledWith('e3');
    fireEvent.click(radio('두 번째 문장'));
    expect(onPick).toHaveBeenLastCalledWith('e2');
    cleanup();
    show({ current: own('e3', 'auto') });
    fireEvent.click(radio('세 번째 문장'));
    expect(onPick).toHaveBeenLastCalledWith('e3');
  });

  it('자동으로 두기는 고른 문장이 있을 때만 보이고 누르면 onAuto', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: '자동으로 두기' }));
    expect(onAuto).toHaveBeenCalledTimes(1);
    cleanup();
    show({ current: own('e3', 'auto') });
    expect(screen.queryByRole('button', { name: '자동으로 두기' })).toBeNull();
    cleanup();
    show({ current: null });
    expect(screen.queryByRole('button', { name: '자동으로 두기' })).toBeNull();
  });

  it('Esc를 누르면 취소한다', () => {
    show();
    fireEvent.keyDown(radio('첫 문장'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('저장 중에는 radio와 버튼이 꺼지고 Esc도 듣지 않는다', () => {
    show({ busy: true });
    for (const r of screen.getAllByRole('radio'))
      expect((r as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '취소' }) as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: '자동으로 두기' }) as HTMLButtonElement).disabled
    ).toBe(true);
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('지금 문장(없으면 첫 문장)만 Tab으로 닿고, 화살표로 문장 사이를 옮긴다', () => {
    show();
    const [r3, r2, r1] = [radio('세 번째 문장'), radio('두 번째 문장'), radio('첫 문장')];
    expect([r3.tabIndex, r2.tabIndex, r1.tabIndex]).toEqual([-1, 0, -1]);

    r2.focus();
    fireEvent.keyDown(r2, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(r1);
    expect([r3.tabIndex, r2.tabIndex, r1.tabIndex]).toEqual([-1, -1, 0]);
    fireEvent.keyDown(r1, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(r3); // 끝에서 처음으로 돈다
    fireEvent.keyDown(r3, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(r1);
    fireEvent.keyDown(r1, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(r2); // 생각만 있는 기록은 건너뛴다
    fireEvent.keyDown(r2, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(r1);
    expect(onPick).not.toHaveBeenCalled(); // 옮기기만 하고 고르지는 않는다
    cleanup();

    show({ current: null });
    expect(radio('세 번째 문장').tabIndex).toBe(0);
    expect(
      screen.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')
    ).toBe(true);
  });

  it('긴 문장은 여섯 줄에서 접는다 — display를 block으로 덮어 접기를 끄지 않는다', () => {
    show();
    const text = within(radio('세 번째 문장')).getByText('세 번째 문장');
    expect(text.className).toContain('line-clamp-6');
    expect(text.className.split(/\s+/)).not.toContain('block');
  });

  it('고르지 않은 동그라미는 종이 위에서 보이는 색(ink-sub)이다', () => {
    show({ current: own('e3', 'picked') });
    const circle = (name: string) => radio(name).querySelector('span[aria-hidden]') as HTMLElement;
    expect(circle('두 번째 문장').className).toContain('text-ink-sub');
    expect(circle('두 번째 문장').className).not.toContain('text-hairline-strong');
    expect(circle('세 번째 문장').className).toContain('text-accent');
  });
});
