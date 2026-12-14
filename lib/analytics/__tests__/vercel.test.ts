import { describe, expect, it } from 'vitest';
import { vercelAnalyticsActive, vercelAnalyticsBeforeSend } from '../vercel';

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
  const effective = Date.parse('2026-12-21T00:00:00+09:00');

  it('시행 시각부터 켠다', () => {
    expect(vercelAnalyticsActive('production', effective)).toBe(true);
    expect(vercelAnalyticsActive('production', effective - 1)).toBe(false);
  });

  it('프리뷰·개발에서는 끈다', () => {
    expect(vercelAnalyticsActive('preview', effective)).toBe(false);
    expect(vercelAnalyticsActive(undefined, effective)).toBe(false);
  });
});
