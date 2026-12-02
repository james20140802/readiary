// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  quotes: [
    { id: 'q1', date: '2026-03-14', quote: '쌓이는 문장' },
    { id: 'q2', date: '2026-03-15', quote: '두 번째 문장' },
  ],
  entryDates: ['2026-03-14', '2026-03-15'],
  today: '2026-12-01',
};
const closing = { body: '첫 줄\n둘째 줄', createdAt: '2026-03-20T03:00:00.000Z' };

const colophon = (c: HTMLElement) => c.querySelector('.border-t.border-ink') as HTMLElement;
const slips = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLElement>('.pile-slip'));
const memo = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLElement>('.memo-slip'));
const position = (c: HTMLElement) => c.querySelector('[aria-live="polite"]')?.textContent;

describe('발췌집의 책 후기', () => {
  it('따로 떨어진 구역 없이 묶음의 첫 장이고 간지가 아닌 메모지 재질이다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    const all = slips(container);
    expect(all.length).toBe(3);
    const first = all[0];
    expect(first.className).toContain('memo-slip');
    expect(first.className).not.toContain('vellum-slip');
    expect(all.slice(1).every((s) => s.className.includes('vellum-slip'))).toBe(true);
    expect(memo(container)).toEqual([first]);
    expect(first.textContent).toContain('책 후기');
    expect(first.textContent).toContain('3월 20일');
    // 처음에는 후기 장이 맨 위(inert 아님)
    expect(first.hasAttribute('inert')).toBe(false);
    expect(all[1].hasAttribute('inert')).toBe(true);
    // 묶음 바깥의 별도 구역은 없다
    expect(container.querySelector('section[aria-label="책 후기"]')).toBeNull();
    // 판권은 묶음 뒤
    const pile = container.querySelector('[aria-label^="옮겨 적은 문장 묶음"]') as HTMLElement;
    expect(pile.contains(first)).toBe(true);
    expect(
      pile.compareDocumentPosition(colophon(container)) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('묶음의 이름표가 첫 장이 책 후기라고 알려준다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    const pile = container.querySelector('[role="group"]') as HTMLElement;
    expect(pile.getAttribute('aria-label')).toContain('첫 장은 책 후기');
    cleanup();
    const none = render(h(ExcerptReader, base));
    const group = none.container.querySelector('[role="group"]') as HTMLElement;
    expect(group.getAttribute('aria-label')).not.toContain('책 후기');
  });

  it('열면 후기 장이 맨 위이고, 넘기면 문장이 나오며, 한 바퀴 돌아 다시 후기로 온다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    expect(position(container)).toBe('1/3 · 책 후기');
    fireEvent.click(screen.getByRole('button', { name: '다음 장' }));
    expect(position(container)).toBe('2/3');
    fireEvent.click(screen.getByRole('button', { name: '다음 장' }));
    expect(position(container)).toBe('3/3');
    fireEvent.click(screen.getByRole('button', { name: '다음 장' }));
    expect(position(container)).toBe('1/3 · 책 후기');
  });

  it('후기가 없으면 위치 표시는 그대로다', () => {
    const { container } = render(h(ExcerptReader, base));
    expect(position(container)).toBe('1/2');
    fireEvent.click(screen.getByRole('button', { name: '다음 장' }));
    expect(position(container)).toBe('2/2');
  });

  it('한 줄로 펼치면 후기가 첫 li다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    fireEvent.click(screen.getByRole('button', { name: '한 줄로 펼치기' }));
    const items = Array.from(container.querySelectorAll('ol > li'));
    expect(items.length).toBe(3);
    const first = items[0] as HTMLElement;
    expect(first.className).toContain('memo-slip');
    expect(first.className).not.toContain('vellum-slip');
    expect(first.textContent).toContain('첫 줄');
    expect(items[1].className).toContain('vellum-slip');
    expect(memo(container).length).toBe(1);
  });

  it('본문은 줄바꿈을 그대로 두고 길면 접는다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    const body = screen.getByText(
      (_, el) => el?.textContent === '첫 줄\n둘째 줄' && el.tagName === 'P'
    );
    expect(memo(container)[0].contains(body)).toBe(true);
    expect(body.className).toContain('whitespace-pre-wrap');
    expect(body.className).toContain('break-words');
    expect(body.style.webkitLineClamp).not.toBe('');
  });

  it('문장이 없는 발췌집에는 후기 한 장만 놓이고 빈 안내문은 그대로다', () => {
    const { container } = render(
      h(ExcerptReader, { ...base, quotes: [], entryDates: [], closing })
    );
    expect(screen.getByText(/옮겨 적은 문장이 없어요/)).toBeTruthy();
    expect(memo(container).length).toBe(1);
    expect(container.querySelector('[role="group"]')).toBeNull();
    expect(screen.queryByRole('button', { name: '한 줄로 펼치기' })).toBeNull();
    expect(memo(container)[0].textContent).toContain('첫 줄');
  });

  it('closing이 없거나 null이면 후기 장이 없다', () => {
    const none = render(h(ExcerptReader, base));
    expect(memo(none.container).length).toBe(0);
    cleanup();
    const nul = render(h(ExcerptReader, { ...base, closing: null }));
    expect(memo(nul.container).length).toBe(0);
    expect(slips(nul.container).length).toBe(2);
  });

  it('내 글이 나만 보기면 날짜 곁에 나만 보기를 적는다', () => {
    const { container } = render(
      h(ExcerptReader, { ...base, closing: { ...closing, isPrivate: true } })
    );
    const slip = memo(container)[0];
    const mark = screen.getByText('나만 보기');
    expect(slip.contains(mark)).toBe(true);
    const time = slip.querySelector('time') as HTMLElement;
    expect(mark.parentElement).toBe(time.parentElement);
    expect(mark.className).toContain('text-[13px]');
    // 다크 메모지 위에서 ink-sub는 대비가 모자라 라벨·날짜·나만 보기는 ink를 쓴다
    expect(time.parentElement?.className).toContain('text-ink');
    expect(time.parentElement?.className).not.toContain('text-ink-sub');
    expect(time.parentElement?.className).not.toContain('text-ink-faint');
  });

  it('공개 글이거나 isPrivate가 없으면 나만 보기가 없다', () => {
    render(h(ExcerptReader, { ...base, closing: { ...closing, isPrivate: false } }));
    expect(screen.queryByText('나만 보기')).toBeNull();
    cleanup();
    render(h(ExcerptReader, { ...base, closing }));
    expect(screen.queryByText('나만 보기')).toBeNull();
  });

  it('내보내기 버튼에는 closing을 넘기지 않고 문장 수에도 세지 않는다', () => {
    const { container } = render(h(ExcerptReader, { ...base, closing }));
    expect(exportProps.last).toBeTruthy();
    expect(exportProps.last).not.toHaveProperty('closing');
    expect(exportProps.last?.quotes).toEqual(base.quotes);
    expect(colophon(container).textContent).toContain('문장 2');
  });
});
