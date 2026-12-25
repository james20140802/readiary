import { describe, expect, it } from 'vitest';
import { detectInAppBrowser } from '../inAppBrowser';

const URL_ = 'https://www.readiary.net/login?redirect=%2Finvite%2Fabc';

const UA = {
  safari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  kakaoIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0',
  kakaoAndroid:
    'Mozilla/5.0 (Linux; Android 15; SM-S921N Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36;KAKAOTALK 2410900',
  instagramIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 361.0.0.35.82 (iPhone15,2; iOS 18_2; ko_KR; ko; scale=3.00; 1179x2556; 672535977)',
  instagramAndroid:
    'Mozilla/5.0 (Linux; Android 15; SM-S921N Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 361.0.0.35.82 Android',
  threadsIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 361.0.0.27.83 (iPhone15,2; iOS 18_2; ko_KR; ko)',
  threadsAndroid:
    'Mozilla/5.0 (Linux; Android 15; SM-S921N Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Barcelona 361.0.0.27.83 Android',
  lineIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.20.0',
};

describe('detectInAppBrowser', () => {
  it('일반 브라우저는 앱 안 브라우저로 보지 않는다', () => {
    expect(detectInAppBrowser(UA.safari, URL_)).toBeNull();
    expect(detectInAppBrowser(UA.chromeAndroid, URL_)).toBeNull();
  });

  it('카카오톡은 아이폰·안드로이드 모두 바깥 브라우저 열기 링크를 준다', () => {
    const expected = `kakaotalk://web/openExternal?url=${encodeURIComponent(URL_)}`;
    expect(detectInAppBrowser(UA.kakaoIos, URL_)).toMatchObject({
      app: 'kakaotalk',
      platform: 'ios',
      openExternalHref: expected,
    });
    expect(detectInAppBrowser(UA.kakaoAndroid, URL_)).toMatchObject({
      app: 'kakaotalk',
      platform: 'android',
      openExternalHref: expected,
    });
  });

  it('아이폰 인스타그램·스레드는 확실한 열기 링크가 없어 메뉴 안내로 돌린다', () => {
    expect(detectInAppBrowser(UA.instagramIos, URL_)).toMatchObject({
      app: 'instagram',
      platform: 'ios',
      openExternalHref: null,
    });
    expect(detectInAppBrowser(UA.threadsIos, URL_)).toMatchObject({
      app: 'threads',
      platform: 'ios',
      openExternalHref: null,
    });
  });

  it('안드로이드 인스타그램·스레드는 Chrome intent로 연다(경로·쿼리 유지)', () => {
    const ig = detectInAppBrowser(UA.instagramAndroid, URL_);
    expect(ig?.app).toBe('instagram');
    expect(ig?.openExternalHref).toBe(
      'intent://www.readiary.net/login?redirect=%2Finvite%2Fabc' +
        '#Intent;scheme=https;package=com.android.chrome;' +
        `S.browser_fallback_url=${encodeURIComponent(URL_)};end`
    );
    expect(detectInAppBrowser(UA.threadsAndroid, URL_)?.app).toBe('threads');
  });

  it('라인은 openExternalBrowser=1을 붙인다', () => {
    const line = detectInAppBrowser(UA.lineIos, URL_);
    expect(line?.app).toBe('line');
    expect(line?.openExternalHref).toBe(`${URL_}&openExternalBrowser=1`);
  });
});
