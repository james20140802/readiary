import { describe, expect, it } from 'vitest';
import { APP_ROUTE_PREFIXES } from '@/lib/routes';
import { entryVia, pickUtm, referrerDomain, screenName, scrubUrl } from '../normalize';

const UUID = '8f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

describe('screenName — 주소의 개인 값을 화면 이름으로 바꾼다', () => {
  it('닉네임과 기록 ID를 지운다', () => {
    expect(screenName(`/social/u/책벌레-0421/entry/${UUID}`)).toBe('/social/u/[user]/entry/[id]');
    expect(screenName(`/social/u/${encodeURIComponent('책벌레-0421')}/books/${UUID}`)).toBe(
      '/social/u/[user]/books/[id]'
    );
    expect(screenName('/invite/책벌레-0421')).toBe('/invite/[user]');
    expect(screenName(`/share/e/${UUID}`)).toBe('/share/e/[id]');
    expect(screenName(`/books/${UUID}`)).toBe('/books/[id]');
    expect(screenName(`/entry/${UUID}/edit`)).toBe('/entry/[id]/edit');
  });

  it('달과 해는 자리 이름으로 둔다', () => {
    expect(screenName('/excerpts/2026-11')).toBe('/excerpts/[month]');
    expect(screenName('/excerpts/2026-11/export')).toBe('/excerpts/[month]/export');
    expect(screenName(`/books/${UUID}/excerpts/export`)).toBe('/books/[id]/excerpts/export');
    expect(screenName('/profile/diary/2026')).toBe('/profile/diary/[year]');
  });

  it('고정된 화면 이름은 그대로 둔다', () => {
    expect(screenName('/')).toBe('/');
    expect(screenName('/today')).toBe('/today');
    expect(screenName('/today/')).toBe('/today');
    expect(screenName('/books/new')).toBe('/books/new');
    expect(screenName('/signup/email')).toBe('/signup/email');
    expect(screenName('/notifications/inbox')).toBe('/notifications/inbox');
  });

  it('모르는 첫 마디는 other로 묶는다', () => {
    expect(screenName('/totally/unknown')).toBe('other');
    expect(screenName('/bookstore')).toBe('other');
  });

  it('앱 화면 접두사는 모두 이름을 받는다', () => {
    for (const prefix of APP_ROUTE_PREFIXES) expect(screenName(prefix)).not.toBe('other');
  });
});

describe('referrerDomain', () => {
  it('다른 사이트는 도메인만 남긴다', () => {
    expect(referrerDomain('https://l.instagram.com/?u=abc&e=x', 'www.readiary.net')).toBe(
      'l.instagram.com'
    );
  });

  it('같은 사이트, 빈 값, 잘못된 값은 null', () => {
    expect(referrerDomain('https://www.readiary.net/today', 'www.readiary.net')).toBeNull();
    expect(referrerDomain('', 'www.readiary.net')).toBeNull();
    expect(referrerDomain('not a url', 'www.readiary.net')).toBeNull();
  });
});

describe('pickUtm', () => {
  it('utm_source·medium·campaign만 남긴다', () => {
    expect(pickUtm('?utm_source=threads&utm_campaign=dec&email=a@b.c&utm_term=x')).toEqual({
      utm_source: 'threads',
      utm_campaign: 'dec',
    });
  });

  it('값은 64자로 자르고 빈 값은 버린다', () => {
    expect(pickUtm(`?utm_source=${'a'.repeat(100)}&utm_medium=`)).toEqual({
      utm_source: 'a'.repeat(64),
    });
  });
});

describe('entryVia', () => {
  it('초대·공유·알림·직접을 가른다', () => {
    expect(entryVia('/invite/x', '')).toBe('invite');
    expect(entryVia(`/share/e/${UUID}`, '')).toBe('share');
    expect(entryVia('/notifications/inbox', '?from=push')).toBe('notification');
    expect(entryVia('/today', '?from=email&kind=news')).toBe('notification');
    expect(entryVia('/', '?utm_source=threads')).toBe('direct');
  });
});

describe('scrubUrl', () => {
  it('경로는 화면 이름으로, 쿼리는 UTM만 남기고 조각은 지운다', () => {
    expect(scrubUrl(`https://www.readiary.net/entry/${UUID}?utm_source=x&q=비밀#top`)).toBe(
      'https://www.readiary.net/entry/[id]?utm_source=x'
    );
    expect(scrubUrl('https://www.readiary.net/auth/callback?code=secret')).toBe(
      'https://www.readiary.net/auth/callback'
    );
  });

  it('주소가 아니면 빈 문자열', () => {
    expect(scrubUrl('garbage')).toBe('');
  });
});
