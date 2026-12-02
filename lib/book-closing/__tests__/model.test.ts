import { describe, expect, it } from 'vitest';
import { closingDate, isOwnPrivate, shownClosing } from '../model';
import type { BookClosing } from '../types';

const own = (isPrivate = false): BookClosing => ({
  mode: 'own',
  closing: {
    body: '좋았다',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    isPrivate,
  },
});
const friend: BookClosing = {
  mode: 'friend',
  closing: { body: '친구 글', createdAt: '2026-12-01T00:00:00Z' },
};

describe('shownClosing', () => {
  it('완독하지 않은 책이면 내 글도 null', () => {
    expect(shownClosing(own(), false)).toBeNull();
  });
  it('완독한 책이면 글을 돌려준다', () => {
    expect(shownClosing(friend, true)).toEqual(friend.closing);
    expect(shownClosing(own(), true)).toEqual((own() as { closing: unknown }).closing);
  });
  it('응답이 없으면 null', () => {
    expect(shownClosing(null, true)).toBeNull();
    expect(shownClosing(undefined, true)).toBeNull();
    expect(shownClosing({ mode: 'own', closing: null }, true)).toBeNull();
  });
});

describe('isOwnPrivate', () => {
  it('내 글이 나만 보기일 때만 true', () => {
    expect(isOwnPrivate(own(true))).toBe(true);
    expect(isOwnPrivate(own(false))).toBe(false);
    expect(isOwnPrivate(friend)).toBe(false);
    expect(isOwnPrivate(null)).toBe(false);
    expect(isOwnPrivate({ mode: 'own', closing: null })).toBe(false);
  });
});

describe('closingDate', () => {
  it('KST 날짜로 바꾼다', () => {
    expect(closingDate('2026-12-31T15:30:00Z')).toBe('2027-01-01');
  });
});
