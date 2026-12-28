import { describe, expect, it } from 'vitest';
import { frameFor, isWidePlain, ruledFor, showsNav, tabFor } from '../routes';

describe('frameFor', () => {
  it.each([
    ['/', 'landing'],
    ['/login', 'bare'],
    ['/share/e/abc', 'bare'],
    ['/invite/x', 'bare'],
    ['/privacy', 'bare'],
    ['/account/restore', 'bare'],
    ['/books', 'leaves'],
    ['/books/1', 'leaves'],
    ['/books/new', 'plain'],
    ['/books/1/excerpts', 'plain'],
    ['/books/1/entry/new', 'plain'],
    ['/bookstore', 'plain'],
    ['/today', 'leaves'],
    ['/entry/abc', 'leaves'],
    ['/entry/abc/edit', 'plain'],
    ['/entryish/abc', 'plain'],
    ['/social/u/a/entry/abc', 'leaves'],
    ['/sharing', 'plain'],
    ['/excerpts', 'plain'],
    ['/excerpts/2026-03', 'plain'],
    ['/excerpts/2026-03/compose', 'plain'],
  ])('%s의 틀은 %s', (p, f) => expect(frameFor(p)).toBe(f));
});

describe('isWidePlain', () => {
  it('책 등록만 넓은 plain 폭을 쓴다', () => {
    expect(isWidePlain('/books/new')).toBe(true);
    expect(isWidePlain('/books')).toBe(false);
    expect(isWidePlain('/settings')).toBe(false);
  });
});

describe('ruledFor', () => {
  it('틀마다 괘선', () => {
    expect(ruledFor('leaves')).toBe('margin');
    expect(ruledFor('feed')).toBe('margin');
    expect(ruledFor('plain')).toBe('plain');
    expect(ruledFor('bare')).toBe('plain');
    expect(ruledFor('landing')).toBeNull();
  });

  it('다시 읽는 화면은 plain 틀에도 여백선을 깐다(엮기·기록 남기기 같은 도구 화면은 빼고)', () => {
    for (const path of [
      '/excerpts',
      '/excerpts/2026-10',
      '/social/u/mock-0001/excerpts',
      '/social/u/mock-0001/excerpts/2026-10',
      '/books/b1/excerpts',
      '/social/u/mock-0001',
      '/social/u/mock-0001/books',
      '/social/u/mock-0001/books/b1',
      '/social/talk/d1',
    ]) {
      expect(frameFor(path)).toBe('plain');
      expect(ruledFor(frameFor(path), path)).toBe('margin');
    }
    for (const path of [
      '/excerpts/2026-10/compose',
      '/excerpts/2026-10/export',
      '/books/b1/excerpts/export',
      '/books/b1/entry/new',
      '/books/new',
      '/search',
      '/social',
      '/social/friends',
      '/social/notifications',
      '/notifications/inbox',
      '/social/talk',
      '/social/talk/new',
    ]) {
      expect(ruledFor(frameFor(path), path)).toBe('plain');
    }
  });
});

describe('tabFor', () => {
  it.each([
    ['/today', 'today'],
    ['/entry/1', 'today'],
    ['/entry/1/edit', 'today'],
    ['/pilsa', 'today'],
    ['/books', 'books'],
    ['/books/1/excerpts', 'books'],
    ['/social', 'social'],
    ['/social/u/a', 'social'],
    ['/social/notifications', 'bell'],
    ['/notifications/inbox', 'bell'],
    ['/profile', 'me'],
    ['/settings', 'me'],
    ['/excerpts', 'me'],
    ['/excerpts/2026-03', 'me'],
    ['/excerpts/2026-03/compose', 'me'],
    ['/excerptsish', null],
    ['/search', 'search'],
    ['/bookstore', null],
    ['/', null],
  ])('%s → %s', (p, t) => expect(tabFor(p)).toBe(t));
});

describe('showsNav', () => {
  it('메뉴는 로그인한 앱 화면에서만', () => {
    expect(showsNav('plain', true)).toBe(true);
    expect(showsNav('plain', false)).toBe(false);
    expect(showsNav('bare', true)).toBe(false);
    expect(showsNav('landing', true)).toBe(false);
  });
});

describe('나 화면', () => {
  it('나는 장 넘김(leaves), 설정은 도구 화면(plain)', () => {
    expect(frameFor('/profile')).toBe('leaves');
    expect(frameFor('/settings')).toBe('plain');
  });
});

describe('오늘', () => {
  it('오늘은 간지 틀(여백선·장 넘김), 비슷한 접두사는 아니다', () => {
    expect(frameFor('/today')).toBe('leaves');
    expect(frameFor('/todayx')).toBe('plain');
  });
});

describe('한 해의 책', () => {
  it('연표는 프로필 아래지만 plain 틀, 여백선은 연표가 스스로 긋는다, 탭은 나', () => {
    expect(frameFor('/profile/diary/2026')).toBe('plain');
    expect(ruledFor('plain', '/profile/diary/2026')).toBe('plain');
    expect(tabFor('/profile/diary/2026')).toBe('me');
    expect(frameFor('/profile')).toBe('leaves');
    expect(frameFor('/profile/edit')).toBe('leaves');
  });
});
