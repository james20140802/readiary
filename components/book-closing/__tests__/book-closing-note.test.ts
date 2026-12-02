// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import BookClosingNote from '../BookClosingNote';

afterEach(cleanup);

const BODY = '첫 줄이에요.\n둘째 줄이에요.';

describe('BookClosingNote', () => {
  it('덮으며 구역에 본문을 줄바꿈 그대로 놓는다', () => {
    render(h(BookClosingNote, { body: BODY, createdAt: '2026-11-20T09:00:00Z' }));
    const region = screen.getByRole('region', { name: '책 후기' });
    expect(within(region).getByText('책 후기')).toBeTruthy();
    const body = within(region).getByText(/첫 줄이에요/);
    expect(body.textContent).toBe(BODY);
    expect(body.className).toContain('whitespace-pre-wrap');
  });

  it('쓴 날을 KST 날짜로 보인다', () => {
    render(h(BookClosingNote, { body: BODY, createdAt: '2026-12-31T15:30:00Z' }));
    expect(screen.getByText('1.1')).toBeTruthy();
  });

  it('나만 보기는 isPrivate일 때만 보인다', () => {
    render(h(BookClosingNote, { body: BODY, createdAt: '2026-11-20T09:00:00Z' }));
    expect(screen.queryByText('나만 보기')).toBeNull();
    cleanup();
    render(h(BookClosingNote, { body: BODY, createdAt: '2026-11-20T09:00:00Z', isPrivate: true }));
    expect(screen.getByText('나만 보기')).toBeTruthy();
  });

  it('맨 위에 놓이는 글이라 위쪽 헤어라인이 없고, 라벨과 날짜는 한 줄이다', () => {
    render(h(BookClosingNote, { body: BODY, createdAt: '2026-11-20T09:00:00Z', isPrivate: true }));
    const region = screen.getByRole('region', { name: '책 후기' });
    expect(region.className).not.toContain('border-t');
    expect(region.className).toContain('mb-6');
    const label = within(region).getByText('책 후기');
    expect(label.parentElement?.className).not.toContain('lg:flex-col');
    expect(label.parentElement).toBe(within(region).getByText('나만 보기').parentElement);
  });

  it('긴 글은 접을 수 있게 줄 수를 제한하되 줄바꿈은 그대로다', () => {
    render(h(BookClosingNote, { body: BODY, createdAt: '2026-11-20T09:00:00Z' }));
    const body = screen.getByText(/첫 줄이에요/);
    expect(body.style.webkitLineClamp).toBe('8');
    expect(body.className).toContain('whitespace-pre-wrap');
    expect(body.className).toContain('break-words');
  });
});
