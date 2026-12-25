/**
 * 앱 안 브라우저(카카오톡·인스타그램·스레드 등) 알아보기.
 * Google은 이런 내장 웹뷰에서 OAuth 로그인을 막는다(403 disallowed_useragent) — 로그인 화면은
 * Google 버튼 대신 바깥 브라우저로 옮겨 가는 길을 보여준다.
 */

export type InAppApp = 'kakaotalk' | 'instagram' | 'threads' | 'facebook' | 'line' | 'naver';

export interface InAppBrowser {
  app: InAppApp;
  /** 사람에게 보여 줄 앱 이름 */
  appName: string;
  platform: 'android' | 'ios';
  /**
   * 바깥 브라우저로 바로 여는 주소. 확실한 방법이 없으면 null —
   * 그때는 앱의 메뉴 안내와 주소 복사로 대신한다(아이폰 인스타그램·스레드 등).
   */
  openExternalHref: string | null;
}

const APPS: { app: InAppApp; name: string; pattern: RegExp }[] = [
  { app: 'kakaotalk', name: '카카오톡', pattern: /KAKAOTALK/i },
  // 스레드는 인스타그램 웹뷰 위에 있어 둘 다 적힐 수 있으므로 먼저 본다
  { app: 'threads', name: '스레드', pattern: /Barcelona|Threads/ },
  { app: 'instagram', name: '인스타그램', pattern: /Instagram/ },
  { app: 'facebook', name: '페이스북', pattern: /FBAN|FBAV|FB_IAB/ },
  { app: 'line', name: '라인', pattern: /\bLine\// },
  { app: 'naver', name: '네이버', pattern: /NAVER\(inapp/ },
];

/** 현재 주소를 바깥 브라우저로 여는 링크 — 앱과 기기마다 확인된 방법만 쓴다 */
function externalHref(app: InAppApp, platform: 'android' | 'ios', url: string): string | null {
  if (app === 'kakaotalk') {
    return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  }
  if (app === 'line') {
    const next = new URL(url);
    next.searchParams.set('openExternalBrowser', '1');
    return next.toString();
  }
  if (platform === 'android') {
    // Chrome으로 여는 intent. Chrome이 없으면 같은 주소로 돌아온다(안내와 주소 복사가 남아 있다)
    const parsed = new URL(url);
    const scheme = parsed.protocol.replace(':', '');
    return (
      `intent://${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}` +
      `#Intent;scheme=${scheme};package=com.android.chrome;` +
      `S.browser_fallback_url=${encodeURIComponent(url)};end`
    );
  }
  return null;
}

/** User-Agent로 앱 안 브라우저인지 본다. 일반 브라우저면 null */
export function detectInAppBrowser(userAgent: string, url: string): InAppBrowser | null {
  const found = APPS.find(({ pattern }) => pattern.test(userAgent));
  if (!found) return null;
  const platform = /Android/i.test(userAgent) ? 'android' : 'ios';
  return {
    app: found.app,
    appName: found.name,
    platform,
    openExternalHref: externalHref(found.app, platform, url),
  };
}
