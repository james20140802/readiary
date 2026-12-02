/** 화면이 앉는 틀 — 일기장 괘선과 내비 구성을 정한다 */
export type Frame = 'leaves' | 'feed' | 'plain' | 'bare' | 'landing';

/** 내비 없이 괘선만 깔리는 화면(인증 절차·탈퇴 복구·공개 링크·약관) */
const BARE_PREFIXES = [
  '/login',
  '/signup',
  '/onboarding',
  '/auth',
  '/reset-password',
  '/update-password',
  '/share',
  '/invite',
  '/privacy',
  '/terms',
  '/email',
  // 탈퇴 유예 중에는 앱을 쓸 수 없으므로 메뉴 없이 복구 화면만 보인다
  '/account',
] as const;

/** 간지(여백선) 틀을 쓰는 화면 — 화면별 PR이 하나씩 추가한다 */
export const LEAVES_ROUTES: readonly string[] = ['/profile', '/today'];

/**
 * 하위 주소는 다른 틀을 쓰므로 주소 하나만 정확히 맞추는 간지 화면 — 책장(/books)과 책 한 권(/books/[id]).
 * 책 등록(/books/new)과 책 아래 주소(발췌집·기록 남기기)는 여기에 들지 않는다.
 */
export const LEAVES_EXACT: readonly RegExp[] = [/^\/books$/, /^\/books\/(?!new$)[^/]+$/];

/**
 * 틀은 plain(860px 본문)이지만 바탕에 여백선까지 까는 화면 — 다시 읽는 기록이라 일기장 한 장처럼 보인다.
 * - 달의 발췌집: 내 모아 보기·한 권, 친구의 모아 보기·한 권. 엮기(/compose)는 도구 화면이라 들지 않는다.
 * - 책별 발췌집(/books/[id]/excerpts). 기록 남기기(/books/[id]/entry/new)는 도구 화면이다.
 * - 친구의 서재·책장·책 한 권 — 내 프로필·책장·책 한 권(leaves)과 짝이다. 친구의 기록 한 장은 이미 leaves다.
 * - 토론 한 편(/social/talk/[id]) — 문장과 답을 다시 읽는 글이다. 목록과 발제하기(/new)는 도구 화면이다.
 */
export const MARGIN_PLAIN: readonly RegExp[] = [
  /^\/excerpts$/,
  /^\/excerpts\/[^/]+$/,
  /^\/social\/u\/[^/]+\/excerpts(?:\/[^/]+)?$/,
  /^\/books\/[^/]+\/excerpts$/,
  /^\/social\/u\/[^/]+$/,
  /^\/social\/u\/[^/]+\/books(?:\/[^/]+)?$/,
  /^\/social\/talk\/(?!new$)[^/]+$/,
  // 해마다 일기장 — 한 해의 연표
  /^\/profile\/diary\/[^/]+$/,
];

/** 같은 경로이거나 `접두사/…`일 때만 맞는다 (`/sharing`은 `/share`가 아니다) */
function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function frameFor(pathname: string): Frame {
  if (pathname === '/') return 'landing';
  if (BARE_PREFIXES.some((p) => matches(pathname, p))) return 'bare';
  if (/^\/entry\/[^/]+$/.test(pathname) || /^\/social\/u\/[^/]+\/entry\/[^/]+$/.test(pathname))
    return 'leaves';
  // 해마다 일기장은 /profile 아래지만 장 넘김이 아니라 plain 틀이다 — LEAVES_ROUTES보다 먼저 가른다
  if (/^\/profile\/diary\/[^/]+$/.test(pathname)) return 'plain';
  if (LEAVES_ROUTES.some((p) => matches(pathname, p))) return 'leaves';
  if (LEAVES_EXACT.some((re) => re.test(pathname))) return 'leaves';
  return 'plain';
}

/** plain 틀의 기본 860px로는 좁은 화면 — 찾기와 고른 책을 나란히 놓는 책 등록은 시안대로 1040px까지 펼친다 */
export function isWidePlain(pathname: string): boolean {
  return pathname === '/books/new';
}

/** 틀마다 깔 괘선 — 랜딩은 자체 종이를 쓰므로 없다. plain 틀도 MARGIN_PLAIN 화면은 여백선까지 깐다 */
export function ruledFor(frame: Frame, pathname = ''): 'margin' | 'plain' | null {
  if (frame === 'leaves' || frame === 'feed') return 'margin';
  if (frame === 'landing') return null;
  if (frame === 'plain' && MARGIN_PLAIN.some((re) => re.test(pathname))) return 'margin';
  return 'plain';
}

export type TabKey = 'today' | 'books' | 'social' | 'me' | 'search' | 'bell';

/** 메뉴에 나열되는 탭 (검색·알림은 상단 아이콘이라 제외) */
export const NAV_TABS: readonly {
  key: 'today' | 'books' | 'social' | 'me';
  href: string;
  label: string;
}[] = [
  { key: 'today', href: '/today', label: '오늘' },
  { key: 'books', href: '/books', label: '책장' },
  { key: 'social', href: '/social', label: '소셜' },
  { key: 'me', href: '/profile', label: '나' },
];

/** 지금 화면이 어느 탭에 속하는지 — 알림이 소셜보다 먼저 판정된다 */
export function tabFor(pathname: string): TabKey | null {
  if (matches(pathname, '/social/notifications') || matches(pathname, '/notifications'))
    return 'bell';
  if (matches(pathname, '/today') || matches(pathname, '/entry') || matches(pathname, '/pilsa'))
    return 'today';
  if (matches(pathname, '/books')) return 'books';
  if (matches(pathname, '/social')) return 'social';
  if (
    matches(pathname, '/profile') ||
    matches(pathname, '/settings') ||
    matches(pathname, '/excerpts')
  )
    return 'me';
  if (matches(pathname, '/search')) return 'search';
  return null;
}

/** 메뉴는 로그인한 앱 화면에서만 보인다 */
export function showsNav(frame: Frame, loggedIn: boolean): boolean {
  if (frame === 'bare' || frame === 'landing') return false;
  return loggedIn;
}
