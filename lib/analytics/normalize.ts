/**
 * 분석·방문 통계로 보내는 주소에서 개인 값을 지운다 — 처리방침 제5조 제3호·제8호.
 * 경로는 화면 이름(`/books/[id]`)으로, 쿼리는 UTM 세 개만 남긴다. 브라우저와 서버가 같은 규칙을 쓴다.
 */

/** 주소에 나오는 고정된 마디 — 이 밖의 마디는 개인 값으로 보고 자리 이름으로 바꾼다 */
const STATIC_SEGMENTS = new Set([
  'account',
  'auth',
  'books',
  'callback',
  'compose',
  'diary',
  'e',
  'edit',
  'email',
  'entry',
  'excerpts',
  'export',
  'friends',
  'inbox',
  'invite',
  'login',
  'new',
  'notifications',
  'onboarding',
  'pilsa',
  'privacy',
  'profile',
  'reset-password',
  'restore',
  'search',
  'settings',
  'share',
  'signup',
  'social',
  'talk',
  'terms',
  'today',
  'u',
  'unsubscribe',
  'update-password',
  'weekly',
]);

/** 첫 마디로 올 수 있는 화면 — 나머지는 'other'로 묶어 우연한 주소가 이름으로 남지 않게 한다 */
const TOP_LEVEL = new Set([
  'account',
  'auth',
  'books',
  'email',
  'entry',
  'excerpts',
  'export',
  'invite',
  'login',
  'notifications',
  'onboarding',
  'pilsa',
  'privacy',
  'profile',
  'reset-password',
  'search',
  'settings',
  'share',
  'signup',
  'social',
  'terms',
  'today',
  'update-password',
]);

/** 이 마디 다음은 사람(닉네임·태그)이다 */
const USER_PARENTS = new Set(['u', 'invite']);

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const;
type UtmKey = (typeof UTM_KEYS)[number];
const UTM_MAX = 64;

export function screenName(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return '/';
  if (!TOP_LEVEL.has(segments[0])) return 'other';
  const named = segments.map((segment, i) => {
    if (STATIC_SEGMENTS.has(segment)) return segment;
    if (i > 0 && USER_PARENTS.has(segments[i - 1])) return '[user]';
    if (/^\d{4}-\d{2}$/.test(segment)) return '[month]';
    if (/^\d{4}$/.test(segment)) return '[year]';
    return '[id]';
  });
  return `/${named.join('/')}`;
}

export function referrerDomain(referrer: string, selfHost: string): string | null {
  if (!referrer) return null;
  try {
    const { hostname } = new URL(referrer);
    if (!hostname || hostname === selfHost) return null;
    return hostname;
  } catch {
    return null;
  }
}

export function pickUtm(search: string): Partial<Record<UtmKey, string>> {
  const params = new URLSearchParams(search);
  const picked: Partial<Record<UtmKey, string>> = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value) picked[key] = value.slice(0, UTM_MAX);
  }
  return picked;
}

export function entryVia(
  pathname: string,
  search: string
): 'invite' | 'share' | 'notification' | 'direct' {
  const first = pathname.split('/').filter(Boolean)[0];
  if (first === 'invite') return 'invite';
  if (first === 'share') return 'share';
  const from = new URLSearchParams(search).get('from');
  if (from === 'push' || from === 'email') return 'notification';
  return 'direct';
}

export function scrubUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  const utm = new URLSearchParams(pickUtm(parsed.search)).toString();
  const name = screenName(parsed.pathname);
  return `${parsed.origin}${name === 'other' ? '/other' : name}${utm ? `?${utm}` : ''}`;
}
