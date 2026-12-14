import { describe, expect, it } from 'vitest';
import { vercelAnalyticsBeforeSend, vercelAnalyticsRoute } from '../vercel-client';
import { vercelAnalyticsActive } from '../vercel';

const UUID = '8f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

describe('vercelAnalyticsBeforeSend — 방문 통계로 보내기 직전', () => {
  it('주소의 개인 값과 UTM 외 쿼리를 지운다', () => {
    expect(
      vercelAnalyticsBeforeSend(
        { type: 'pageview', url: `https://www.readiary.net/entry/${UUID}?q=x&utm_source=t` },
        {}
      )
    ).toEqual({ type: 'pageview', url: 'https://www.readiary.net/entry/[id]?utm_source=t' });
  });

  it('Do Not Track이 켜져 있으면 보내지 않는다', () => {
    expect(
      vercelAnalyticsBeforeSend(
        { type: 'pageview', url: 'https://www.readiary.net/' },
        { doNotTrack: '1' }
      )
    ).toBeNull();
  });

  it('Global Privacy Control이 켜져 있으면 보내지 않는다', () => {
    expect(
      vercelAnalyticsBeforeSend(
        { type: 'pageview', url: 'https://www.readiary.net/' },
        { globalPrivacyControl: true }
      )
    ).toBeNull();
  });

  it('주소를 읽지 못하면 보내지 않는다', () => {
    expect(vercelAnalyticsBeforeSend({ type: 'pageview', url: 'garbage' }, {})).toBeNull();
  });
});

describe('vercelAnalyticsActive — 프로덕션이고 시행 시각이 지났을 때만', () => {
  const effective = Date.parse('2026-12-22T00:00:00+09:00');

  it('시행 시각부터 켠다', () => {
    expect(vercelAnalyticsActive('production', effective)).toBe(true);
    expect(vercelAnalyticsActive('production', effective - 1)).toBe(false);
  });

  it('프리뷰·개발에서는 끈다', () => {
    expect(vercelAnalyticsActive('preview', effective)).toBe(false);
    expect(vercelAnalyticsActive(undefined, effective)).toBe(false);
  });
});

describe('vercelAnalyticsRoute — 방문 통계의 route 값도 우리가 지운 화면 이름이다', () => {
  it('한글 닉네임이 그대로든 인코딩됐든 [user]로 바뀐다', () => {
    expect(vercelAnalyticsRoute(`/social/u/책벌레-0421/entry/${UUID}`)).toBe(
      '/social/u/[user]/entry/[id]'
    );
    expect(vercelAnalyticsRoute(`/social/u/${encodeURIComponent('책벌레-0421')}`)).toBe(
      '/social/u/[user]'
    );
  });

  it('경로가 없으면 null', () => {
    expect(vercelAnalyticsRoute(null)).toBeNull();
  });
});

describe('클라이언트 모듈은 법적 고지 본문을 불러오지 않는다', () => {
  it('vercel-client.ts가 lib/legal을 import하지 않는다', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../vercel-client.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/lib\/legal/);
  });
});
