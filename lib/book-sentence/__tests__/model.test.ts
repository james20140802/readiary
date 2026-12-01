import { describe, expect, it } from 'vitest';
import { bookFallbackNotice, slipEntry, sourceLabel } from '../model';

const a = { id: 'a', quote: '가', note: null };
const b = { id: 'b', quote: null, note: '생각' };
const c = { id: 'c', quote: '다', note: null };

describe('slipEntry', () => {
  it('정해진 기록이 목록에 있으면 그 기록', () => expect(slipEntry([b, a, c], 'c')).toBe(c));
  it('정해진 기록이 목록에 없으면 최근 기록', () => expect(slipEntry([b, a], 'zzz')).toBe(b));
  it('정해진 기록에 문장이 없으면 최근 기록', () => expect(slipEntry([a, b], 'b')).toBe(a));
  it('정해진 것이 없으면 최근 기록', () => expect(slipEntry([b, a], null)).toBe(b));
  it('기록이 없으면 null', () => expect(slipEntry([], 'a')).toBeNull());
});

it('공개 안내', () => {
  expect(bookFallbackNotice('other')).toBe('나만 보여요 · 친구에게는 다른 문장이 보여요');
  expect(bookFallbackNotice('none')).toBe('나만 보여요');
  expect(bookFallbackNotice(null)).toBeNull();
});

it('정해진 방식', () => {
  expect(sourceLabel('picked')).toBe('내가 고른 문장');
  expect(sourceLabel('auto')).toBe('자동으로 놓인 문장');
  expect(sourceLabel(null)).toBeNull();
});
