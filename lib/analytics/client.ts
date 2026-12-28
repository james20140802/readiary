import type { CaptureResult, PostHogConfig, Properties } from 'posthog-js';
import { createSupabaseClient } from '@/lib/supabase/client';
import { analyticsClientConfig, errorTrackingActive } from './config';
import type { BrowserEvent } from './events';
import { entryVia, pickUtm, referrerDomain, screenName, scrubUrl } from './normalize';

/**
 * 브라우저 이용 분석(posthog-js) — 설계 문서 「사람을 알아보는 방식」「동의 방식」「URL과 자동 속성」.
 *
 * - 꺼져 있으면(개발·프리뷰·시행 전·키 없음) 아무것도 하지 않는다. 추적 방지 신호(GPC·Do Not Track)가 있으면
 *   posthog-js를 불러오지도 않는다(원격 설정 요청도 없다) — 처리방침 제7조 제3항.
 * - 초기화는 opt-out 상태로 한다. 로그인한 독자는 DB의 끄기 설정을 확인한 뒤에만 opt-in 한다 —
 *   다른 기기에서 끈 독자가 새 기기에 로그인해도 첫 화면부터 아무것도 나가지 않는다.
 * - posthog-js는 끄지 않은 독자에게만, 필요할 때 동적으로 불러온다. 로그인한 독자는 끄기 설정을 먼저 확인하고,
 *   끈 독자에게는 불러오지 않는다.
 * - 보낼지 정해지기 전의 이벤트(첫 화면 열람 등)는 10개까지 붙잡아 두었다가 같은 흐름에서 opt-in하면 보낸다.
 *
 * 흐름은 주입 가능한 의존성(`AnalyticsDeps`)으로 만들고, 아래 모듈 함수들이 브라우저 기본값으로 감싼다.
 */

/** 여기서 쓰는 posthog-js 메서드 */
export interface PostHogLike {
  init(key: string, config: Partial<PostHogConfig>): unknown;
  capture(event: string, properties?: Properties): unknown;
  identify(id: string, set?: Properties, setOnce?: Properties): void;
  reset(resetDeviceId?: boolean): void;
  opt_in_capturing(options?: { captureEventName?: string | null | false }): void;
  opt_out_capturing(): void;
  get_distinct_id(): string;
  _isIdentified(): boolean;
  setPersonProperties(set?: Properties, setOnce?: Properties): void;
  register(properties: Properties): void;
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Identity = { analyticsId: string; optedOut: boolean };
type DisplayMode = 'standalone' | 'browser';
type DeviceType = 'mobile' | 'tablet' | 'desktop';

export interface AnalyticsDeps {
  config: { key: string } | null;
  loadPostHog(): Promise<PostHogLike>;
  /** RPC `ensure_analytics_settings` — 어떤 오류든 null */
  ensureSettings(): Promise<Identity | null>;
  /** 로그인한 계정의 가입 시각(ISO). 모르면 null */
  signupCreatedAt(): Promise<string | null>;
  storage: KeyValueStorage | null;
  location: { href: string; pathname: string; search: string; host: string };
  referrer: string;
  /** 주소창만 바꾼다(history.replaceState) */
  replaceUrl(url: string): void;
  gpc: boolean;
  /** navigator.doNotTrack === '1' */
  doNotTrack: boolean;
  displayMode: DisplayMode;
  deviceType: DeviceType;
  now(): number;
}

/** 하루 한 번 `app_opened` — 값은 `분석ID:YYYY-MM-DD`(KST) */
export const APP_OPENED_KEY = 'ra:app_opened';
/** 첫 유입 속성을 보낸 익명 ID — 같은 익명 방문자에게 화면마다 다시 보내지 않는다 */
const FIRST_TOUCH_KEY = 'ra:first_touch';

const BROWSER_EVENT_NAMES: ReadonlySet<string> = new Set<BrowserEvent['name']>([
  'landing_viewed',
  'start_clicked',
  'signup_started',
  'book_finished',
  'app_opened',
  'recall_card_opened',
  'monthly_excerpt_opened',
  'notification_opened',
]);
/** 식별(익명 기록 잇기)과 첫 유입 속성을 싣는 내부 이벤트만 더 허용한다 */
const ALLOWED_EVENTS = new Set([...BROWSER_EVENT_NAMES, '$identify', '$set']);

/**
 * 보내지 않는 속성 — `$`와 `$initial_`·`$session_entry_` 앞머리를 뗀 이름으로 비교한다(`bareKey`).
 * posthog-js는 첫 방문·세션 첫 화면의 캠페인 값을 `$initial_*`·`$session_entry_*`로 모든 이벤트에 붙인다.
 */
const DROPPED_KEYS = new Set([
  'ip',
  // 화면 제목(책 제목이 들어갈 수 있다)
  'title',
  // posthog-js가 fbclid로 만드는 메타 광고 쿠키 값
  'fbc',
  'fbp',
  // 처리방침상 UTM은 source·medium·campaign만 남긴다. 나머지 UTM과 광고 클릭 식별자
  // (posthog-js 1.460.0의 CAMPAIGN_PARAMS 목록)
  'utm_content',
  'utm_term',
  'gclid',
  'gad_source',
  'gclsrc',
  'dclid',
  'gbraid',
  'wbraid',
  'fbclid',
  'msclkid',
  'twclid',
  'li_fat_id',
  'mc_cid',
  'igshid',
  'ttclid',
  'rdt_cid',
  'epik',
  'qclid',
  'sccid',
  'ScCid',
  'SsCid',
  'oppref',
  'bfcid',
  'irclid',
  '_kx',
  // 검색 유입의 검색어와 검색 엔진(검색어는 보내지 않는다)
  'ph_keyword',
  'search_engine',
  // 처리방침의 "기기·운영체제·브라우저 종류와 설치형 앱 여부"를 넘는 기기 정보
  'raw_user_agent',
  'screen_height',
  'screen_width',
  'viewport_height',
  'viewport_width',
  'timezone',
  'timezone_offset',
  'browser_language',
  'browser_language_prefix',
]);

/** `$initial_gclid`·`$session_entry_utm_term`·`initial_gclid`·`$raw_user_agent` → `gclid`·`utm_term`·…  */
function bareKey(key: string): string {
  return key
    .replace(/^\$(initial|session_entry)_/, '')
    .replace(/^initial_/, '')
    .replace(/^\$/, '');
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function kstDay(ms: number): string {
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function kstMonth(iso: string): string | null {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 7) : null;
}

export function displayModeOf(signals: {
  standaloneMedia: boolean;
  iosStandalone?: boolean;
}): DisplayMode {
  return signals.standaloneMedia || signals.iosStandalone === true ? 'standalone' : 'browser';
}

/** iPad Safari는 데스크톱 UA(Macintosh)를 보내므로 터치 지점 수로 가른다 */
export function deviceTypeOf(userAgent: string, maxTouchPoints: number): DeviceType {
  if (/iPad|Tablet/i.test(userAgent)) return 'tablet';
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'tablet';
  if (/Android/i.test(userAgent)) return /Mobile/i.test(userAgent) ? 'mobile' : 'tablet';
  if (/iPhone|iPod|Mobi/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

function scrubProps(props: Properties | undefined, selfHost: string): Properties | undefined {
  if (!props) return props;
  const out: Properties = {};
  for (const [key, value] of Object.entries(props)) {
    if (DROPPED_KEYS.has(bareKey(key))) continue;
    if (typeof value === 'string' && key.startsWith('$')) {
      if (/(^|_)url$/.test(key)) {
        out[key] = scrubUrl(value);
        continue;
      }
      if (/referrer$/.test(key)) {
        out[key] = referrerDomain(value, selfHost) ?? '$direct';
        continue;
      }
      if (/pathname$/.test(key)) {
        out[key] = screenName(value);
        continue;
      }
    }
    out[key] = value;
  }
  return out;
}

/** 오류 메시지에서 남기는 최대 길이 — 처리방침 제1조 제6호의 "앞 300자" */
export const EXCEPTION_MESSAGE_MAX = 300;
/** 한 오류에 딸린 원인·묶음 오류를 몇 개까지 보낼지 */
const MAX_EXCEPTIONS = 5;
/** 한 오류의 스택 프레임을 몇 개까지 보낼지 */
const MAX_FRAMES = 50;

/** 영어 축약형(can't, Kim's)의 작은따옴표를 잠시 바꿔 둘 글자 — 따옴표 쌍으로 잘못 묶이지 않게 */
const APOSTROPHE_HOLD = '\uE000';

/**
 * 첫 따옴표부터 마지막 따옴표까지를 한꺼번에 지운다. JSON 해석 오류는 입력의 앞부분을 따옴표 안에 그대로 붙여서
 * (`"a "secret" b" is not valid JSON`) 안쪽 따옴표로는 글의 경계를 알 수 없다 — 그래서 넓게 지운다.
 * 따옴표가 하나만 남으면 그 뒤를 모두 버린다.
 */
function maskQuoted(text: string, quote: string): string {
  const first = text.indexOf(quote);
  if (first < 0) return text;
  const last = text.lastIndexOf(quote);
  if (last === first) return `${text.slice(0, first)}${quote}…`;
  return `${text.slice(0, first)}${quote}…${quote}${text.slice(last + 1)}`;
}

/**
 * 오류 메시지에서 이용자가 쓴 글이 섞일 수 있는 부분을 지운다 — 따옴표로 묶인 글(길이와 상관없이, 첫 따옴표부터
 * 마지막 따옴표까지), 이메일 주소, 인터넷 주소. 그 뒤 앞 300자만 남긴다.
 * 영어 글자 사이의 작은따옴표(축약형)는 따옴표로 보지 않는다.
 */
export function scrubExceptionMessage(message: unknown): string | undefined {
  if (typeof message !== 'string') return undefined;
  const held = message.replace(/([A-Za-z])'(?=[A-Za-z])/g, `$1${APOSTROPHE_HOLD}`);
  return maskQuoted(maskQuoted(held, '"'), "'")
    .replaceAll(APOSTROPHE_HOLD, "'")
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[^\s@"'<>()]+/g, '[email]')
    .replace(/\b(?:https?|wss?|blob|data):[^\s"'<>)]*/gi, '[url]')
    .slice(0, EXCEPTION_MESSAGE_MAX);
}

/** 프레임의 파일 이름 — 빌드한 스크립트(`/_next/static/…`)는 그대로, 그 밖의 주소(화면 주소 등)는 화면 이름으로 */
function scrubFrameFile(file: unknown): string | undefined {
  if (typeof file !== 'string') return undefined;
  try {
    const url = new URL(file);
    if (url.pathname.startsWith('/_next/static/')) return `${url.origin}${url.pathname}`;
  } catch {
    return undefined;
  }
  return scrubUrl(file) || undefined;
}

function pickFrame(frame: unknown): Properties | null {
  if (typeof frame !== 'object' || frame === null) return null;
  const f = frame as Record<string, unknown>;
  const out: Properties = {};
  if (typeof f.platform === 'string') out.platform = f.platform;
  const filename = scrubFrameFile(f.filename);
  if (filename) out.filename = filename;
  const absPath = scrubFrameFile(f.abs_path);
  if (absPath) out.abs_path = absPath;
  if (typeof f.function === 'string') out.function = f.function.slice(0, 200);
  if (typeof f.lineno === 'number') out.lineno = f.lineno;
  if (typeof f.colno === 'number') out.colno = f.colno;
  if (typeof f.in_app === 'boolean') out.in_app = f.in_app;
  if (typeof f.chunk_id === 'string') out.chunk_id = f.chunk_id;
  return out;
}

function pickException(entry: unknown): Properties | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const e = entry as Record<string, unknown>;
  const out: Properties = {};
  if (typeof e.type === 'string') out.type = e.type.slice(0, 100);
  const value = scrubExceptionMessage(e.value);
  if (value !== undefined) out.value = value;
  if (typeof e.mechanism === 'object' && e.mechanism !== null) {
    const m = e.mechanism as Record<string, unknown>;
    const mechanism: Properties = {};
    for (const key of ['type', 'source', 'handled', 'synthetic', 'exception_id', 'parent_id']) {
      if (['string', 'number', 'boolean'].includes(typeof m[key])) mechanism[key] = m[key];
    }
    out.mechanism = mechanism;
  }
  const stack = e.stacktrace as { frames?: unknown } | undefined;
  if (stack && Array.isArray(stack.frames)) {
    out.stacktrace = {
      type: 'raw',
      frames: stack.frames.slice(-MAX_FRAMES).map(pickFrame).filter(Boolean),
    };
  }
  return out;
}

/**
 * `$exception`의 오류 고유 속성 — 처리방침 제1조 제6호의 오류 기록(종류, 메시지, 코드 위치)과 심각도만 남긴다.
 * 이용자가 정하는 기록(`$exception_steps`)이나 다른 `$exception_*` 값은 보내지 않는다.
 * 화면 이름·기기·브라우저 같은 공통 속성은 다른 이벤트와 같은 규칙(`scrubProps`)을 거친다.
 */
function scrubExceptionProps(props: Properties): Properties {
  const out: Properties = {};
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('$exception_') || key.startsWith('$sentry_')) continue;
    out[key] = value;
  }
  const list = props.$exception_list;
  out.$exception_list = Array.isArray(list)
    ? list.slice(0, MAX_EXCEPTIONS).map(pickException).filter(Boolean)
    : [];
  if (typeof props.$exception_level === 'string') out.$exception_level = props.$exception_level;
  return out;
}

/**
 * `before_send` — 허용 목록 밖의 이벤트는 버리고, 주소는 화면 이름으로, 리퍼러는 도메인으로 바꾸고 IP를 지운다.
 * PostHog가 붙이는 `$initial_*`·`$session_entry_*` 주소도 같은 규칙으로 바꾼다.
 * 모든 이벤트에 `$geoip_disable`을 붙여 PostHog가 위치를 찾지 않게 한다.
 * 오류 기록(`$exception`)은 `allowExceptions`일 때(오류 기록 시행일이 지났을 때)만 보낸다.
 */
export function scrubCapture(
  cr: CaptureResult,
  selfHost: string,
  allowExceptions = false
): CaptureResult | null {
  const isException = cr.event === '$exception';
  if (isException ? !allowExceptions : !ALLOWED_EVENTS.has(cr.event)) return null;
  const scrubbed = scrubProps(cr.properties, selfHost) ?? {};
  // reset(true)가 등록해 둔 $geoip_disable까지 지우므로 보낼 때마다 다시 붙인다
  const out: CaptureResult = {
    ...cr,
    properties: {
      ...(isException ? scrubExceptionProps(scrubbed) : scrubbed),
      $geoip_disable: true,
    },
  };
  if (cr.$set) out.$set = scrubProps(cr.$set, selfHost);
  if (cr.$set_once) out.$set_once = scrubProps(cr.$set_once, selfHost);
  return out;
}

type NotificationEntry = Extract<BrowserEvent, { name: 'notification_opened' }>;

/** `?from=push` 또는 `?from=email[&kind=news]` — 읽은 표시만 지운 주소도 함께 돌려준다 */
function readNotificationEntry(href: string): { event: NotificationEntry; url: string } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const from = url.searchParams.get('from');
  let event: NotificationEntry;
  if (from === 'push') {
    event = { name: 'notification_opened', channel: 'push' };
  } else if (from === 'email') {
    const kind = url.searchParams.get('kind');
    event =
      kind === 'news'
        ? { name: 'notification_opened', channel: 'email', kind }
        : { name: 'notification_opened', channel: 'email' };
    if (kind === 'news') url.searchParams.delete('kind');
  } else {
    return null;
  }
  url.searchParams.delete('from');
  return { event, url: `${url.pathname}${url.search}${url.hash}` };
}

function safely<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export interface AnalyticsClient {
  start(loggedIn: boolean): Promise<void>;
  /**
   * 로그인 상태를 맞춘다 — 서버 prop과 onAuthStateChange가 함께 부른다. 같은 상태(같은 계정)면 아무것도 하지 않고,
   * 바뀌었으면 그 자리에서(동기) 보내기를 멈춘 뒤 새 흐름을 시작한다.
   */
  sync(loggedIn: boolean, userId?: string | null): Promise<void>;
  track(event: BrowserEvent): void;
  /**
   * 앱이 다시 보일 때 — 5분이 지났으면 계정 설정을 다시 읽고(다른 기기에서 끈 것을 따른다),
   * 새로고침 없이 다른 날(KST)에 돌아온 독자의 app_opened를 보낸다
   */
  resume(): void;
  reset(): void;
  setOptOut(optedOut: boolean): Promise<void>;
}

/** 화면이 다시 보일 때 계정 설정을 다시 읽는 최소 간격 — 다른 기기에서 끈 것을 열려 있던 탭에도 적용한다 */
const RECHECK_MS = 5 * 60_000;

/** opt-in 전에 들어온 이벤트를 붙잡아 두는 최대 개수 */
const MAX_HELD = 10;

export function createAnalyticsClient(deps: AnalyticsDeps): AnalyticsClient {
  let ph: PostHogLike | null = null;
  let loading: Promise<PostHogLike | null> | null = null;
  /** opt-in을 마친 뒤에만 true */
  let capturing = false;
  /** 로그인 상태가 바뀌거나 reset·끄기가 되면 진행 중인 흐름을 버린다 */
  let generation = 0;
  /**
   * 아직 보낼지 정해지지 않은 동안(첫 시작 전, 시작 중) true — 이때의 track은 붙잡아 두었다가
   * 같은 흐름에서 opt-in하면 보낸다. 화면의 TrackOnMount는 AnalyticsProvider보다 먼저 실행되고
   * posthog-js는 비동기로 불러오므로, 붙잡지 않으면 첫 화면 이벤트가 사라진다.
   * 끈 독자·확인 실패·reset·로그인 상태 변경이면 버리므로 끈 독자의 이벤트는 나가지 않는다.
   */
  let waiting = true;
  let held: { event: BrowserEvent; run: number }[] = [];

  /** 지금 보내고 있는 로그인 독자의 분석 ID — 익명·끈 독자·멈춘 흐름이면 null */
  let identifiedAs: string | null = null;
  /** 계정 설정을 마지막으로 읽은 시각 */
  let checkedAt = 0;
  /** 마지막 설정 읽기가 실패했다(끈 것과 다르다) — 다음에 화면이 보일 때 다시 읽는다 */
  let checkFailed = false;

  /** 마지막으로 시작한 로그인 상태 — 같은 상태의 중복 시작을 막는다 */
  let current: { loggedIn: boolean; userId: string | null } | null = null;

  /**
   * localStorage를 못 쓰면 posthog-js가 쿠키로 저장하므로 아예 시작하지 않는다(처리방침: 쿠키 없이).
   */
  const storageUsable = () =>
    safely(() => {
      if (!deps.storage) return false;
      deps.storage.setItem('ra:probe', '1');
      deps.storage.removeItem('ra:probe');
      return true;
    }, false);

  const enabled = () => deps.config !== null && !deps.gpc && !deps.doNotTrack && storageUsable();

  /** posthog 호출이 로그아웃·설정 흐름을 깨지 않게 한다 */
  const resetInstance = (instance: PostHogLike) => safely(() => instance.reset(true), undefined);

  /** 지금 흐름을 멈추고 붙잡아 둔 이벤트를 버린다 */
  function stop() {
    generation += 1;
    capturing = false;
    identifiedAs = null;
    checkFailed = false;
    waiting = false;
    held = [];
  }

  function load(): Promise<PostHogLike | null> {
    if (!deps.config) return Promise.resolve(null);
    const key = deps.config.key;
    loading ??= deps
      .loadPostHog()
      .then((instance) => {
        instance.init(key, {
          api_host: '/ingest',
          ui_host: 'https://eu.posthog.com',
          persistence: 'localStorage',
          autocapture: false,
          capture_pageview: false,
          capture_pageleave: false,
          disable_session_recording: true,
          disable_surveys: true,
          advanced_disable_flags: true,
          respect_dnt: true,
          opt_out_capturing_by_default: true,
          // 원격 설정이 켜더라도 확장(히트맵·성능·죽은 클릭·대화·투어·실험)을 싣지 않는다
          enable_heatmaps: false,
          capture_heatmaps: false,
          capture_performance: false,
          // 오류 기록은 처리방침의 오류 기록 시행일(2027-01-28 KST)부터만 — 처리 안 된 오류와 Promise 거절만, 콘솔 오류는 받지 않는다.
          // 시행일 전에 연 화면은 새로 불러올 때까지 켜지지 않고, 그 뒤에 연 화면도 before_send가 한 번 더 시각을 확인한다
          capture_exceptions: errorTrackingActive(deps.now())
            ? {
                capture_unhandled_errors: true,
                capture_unhandled_rejections: true,
                capture_console_errors: false,
              }
            : false,
          capture_dead_clicks: false,
          disable_conversations: true,
          disable_product_tours: true,
          disable_web_experiments: true,
          // 자동 오류는 send()를 거치지 않으므로 여기서도 지금 보내는 중인지(capturing) 본다 — 설정 확인 실패·끄기·reset 뒤에는
          // posthog 인스턴스가 opt-in 상태로 남아 있어도 오류를 보내지 않는다
          before_send: (cr) =>
            cr
              ? scrubCapture(cr, deps.location.host, capturing && errorTrackingActive(deps.now()))
              : null,
        });
        // 모든 이벤트에 붙여 PostHog가 IP로 위치를 찾지 않게 한다(프록시가 IP를 넘기지 않더라도)
        instance.register({ $geoip_disable: true });
        ph = instance;
        return instance;
      })
      .catch(() => null);
    return loading;
  }

  function send(event: BrowserEvent) {
    if (!ph || !capturing) return;
    const { name, ...properties } = event;
    ph.capture(name, properties);
  }

  function track(event: BrowserEvent) {
    if (capturing) {
      send(event);
      return;
    }
    if (!waiting || held.length >= MAX_HELD || !enabled()) return;
    held.push({ event, run: generation });
  }

  /** opt-in을 마쳤다 — 같은 흐름에서 붙잡아 둔 이벤트만 보낸다 */
  function beginCapturing(run: number) {
    capturing = true;
    waiting = false;
    const ready = held.filter((h) => h.run === run);
    held = [];
    for (const { event } of ready) send(event);
  }

  function sendAppOpened(analyticsId: string) {
    const marker = `${analyticsId}:${kstDay(deps.now())}`;
    if (safely(() => deps.storage?.getItem(APP_OPENED_KEY), null) === marker) return;
    send({ name: 'app_opened', display_mode: deps.displayMode, device_type: deps.deviceType });
    safely(() => deps.storage?.setItem(APP_OPENED_KEY, marker), undefined);
  }

  async function runLoggedIn(
    instance: PostHogLike,
    run: number,
    identity: Identity,
    openEvents: boolean
  ) {
    const createdAt = await deps.signupCreatedAt().catch(() => null);
    if (run !== generation) return false;
    // 다른 독자로 식별된 브라우저 — opt-in 전에 끊는다(reset은 동의 상태도 되돌린다)
    if (instance._isIdentified() && instance.get_distinct_id() !== identity.analyticsId) {
      resetInstance(instance);
    }
    // $identify(익명 기록 잇기)도 opt-out 중에는 버려지므로 opt-in을 먼저 한다
    instance.opt_in_capturing({ captureEventName: false });
    const month = createdAt ? kstMonth(createdAt) : null;
    instance.identify(identity.analyticsId, {}, month ? { signup_month: month } : {});
    beginCapturing(run);
    identifiedAs = identity.analyticsId;
    if (openEvents) sendAppOpened(identity.analyticsId);
    return true;
  }

  /** `entry`는 알림 표시를 지우기 전의 주소 — 지운 뒤에 읽으면 알림 유입을 알 수 없다 */
  function runAnonymous(
    instance: PostHogLike,
    run: number,
    entry: { pathname: string; search: string }
  ) {
    if (instance._isIdentified()) resetInstance(instance);
    instance.opt_in_capturing({ captureEventName: false });
    beginCapturing(run);
    const anonymousId = instance.get_distinct_id();
    if (safely(() => deps.storage?.getItem(FIRST_TOUCH_KEY), null) === anonymousId) return;
    const { pathname, search } = entry;
    const firstTouch: Properties = { ...pickUtm(search) };
    const domain = referrerDomain(deps.referrer, deps.location.host);
    if (domain) firstTouch.first_referrer_domain = domain;
    firstTouch.first_screen = screenName(pathname);
    firstTouch.entry_via = entryVia(pathname, search);
    instance.setPersonProperties(undefined, firstTouch);
    safely(() => deps.storage?.setItem(FIRST_TOUCH_KEY, anonymousId), undefined);
  }

  async function start(
    loggedIn: boolean,
    openEvents = true,
    userId: string | null = null
  ): Promise<void> {
    capturing = false;
    identifiedAs = null;
    if (!enabled()) {
      waiting = false;
      held = [];
      return;
    }
    // 첫 시작이면 그 전에 붙잡아 둔 이벤트를 이 흐름에 넘기고, 아니면(로그인 상태 변경) 버린다
    if (current === null) held = held.map((h) => ({ ...h, run: generation + 1 }));
    else held = [];
    const run = ++generation;
    waiting = true;
    current = { loggedIn, userId };
    const landing = { pathname: deps.location.pathname, search: deps.location.search };
    const entry = openEvents ? readNotificationEntry(deps.location.href) : null;
    if (entry) safely(() => deps.replaceUrl(entry.url), undefined);

    const settle = () => {
      if (run !== generation) return;
      waiting = false;
      held = [];
    };

    let identity: Identity | null = null;
    if (loggedIn) {
      // 끈 독자에게는 posthog-js를 불러오지도 않는다(스크립트·원격 설정 요청 없음)
      checkedAt = deps.now();
      checkFailed = false;
      identity = await deps.ensureSettings().catch(() => null);
      if (run !== generation) return;
      checkFailed = identity === null;
      if (!identity || identity.optedOut) {
        if (identity?.optedOut && ph) safely(() => ph?.opt_out_capturing(), undefined);
        return settle();
      }
    }
    const instance = await load();
    if (run !== generation) return;
    if (!instance) return settle();
    if (identity) {
      if (!(await runLoggedIn(instance, run, identity, openEvents))) return settle();
    } else {
      runAnonymous(instance, run, landing);
    }
    if (entry) send(entry.event);
  }

  return {
    start: (loggedIn) => start(loggedIn),
    sync(loggedIn, userId) {
      if (current && current.loggedIn === loggedIn) {
        const sameUser = !userId || !current.userId || current.userId === userId;
        if (sameUser) {
          if (userId) current.userId = userId;
          return Promise.resolve();
        }
      }
      return start(loggedIn, true, userId ?? null);
    },
    track,
    resume() {
      if (!current?.loggedIn) return;
      const due = deps.now() - checkedAt >= RECHECK_MS;
      if (capturing && identifiedAs) {
        if (!due) {
          sendAppOpened(identifiedAs);
          return;
        }
      } else if (!checkFailed || !due) {
        // 끈 독자·멈춘 흐름은 그대로 둔다. 읽기에 실패했으면 5분 뒤 다시 읽는다
        return;
      }
      // 다른 기기에서 껐을 수 있다 — 설정을 다시 읽는 동안은 붙잡아 두고, 껐으면 버린다
      start(true, true, current.userId).catch(() => {});
    },
    reset() {
      stop();
      if (ph) resetInstance(ph);
      safely(() => deps.storage?.removeItem(APP_OPENED_KEY), undefined);
    },
    async setOptOut(optedOut) {
      if (optedOut) {
        // 불러오는 중이어도 흐름을 끊어 opt-in에 이르지 않게 한다
        stop();
        if (ph) safely(() => ph?.opt_out_capturing(), undefined);
        return;
      }
      // 끈 채로 시작해 posthog-js를 불러오지 않았던 독자도 다시 켜면 여기서 시작한다
      if (current?.loggedIn) await start(true, false, current.userId);
    },
  };
}

// ── 브라우저 기본값 ──────────────────────────────────────────────

type NavigatorExtras = Navigator & { globalPrivacyControl?: boolean; standalone?: boolean };

function browserDeps(): AnalyticsDeps {
  const nav = navigator as NavigatorExtras;
  return {
    config: analyticsClientConfig(),
    loadPostHog: async () => (await import('posthog-js')).default as unknown as PostHogLike,
    async ensureSettings() {
      try {
        // lib/analytics/settings.ts는 서버 전용 관리자 클라이언트를 불러오므로 여기서 RPC를 직접 부른다
        const { data, error } = await createSupabaseClient().rpc(
          'ensure_analytics_settings' as never
        );
        if (error) return null;
        const row = (Array.isArray(data) ? data[0] : data) as
          | { analytics_id: string; opted_out: boolean }
          | null
          | undefined;
        return row ? { analyticsId: row.analytics_id, optedOut: row.opted_out } : null;
      } catch {
        return null;
      }
    },
    async signupCreatedAt() {
      // 저장된 세션만 읽는다(네트워크 없음) — 가입 월만 쓰므로 검증된 사용자 정보까지는 필요 없다
      const { data } = await createSupabaseClient().auth.getSession();
      return data.session?.user.created_at ?? null;
    },
    storage: safely(() => window.localStorage, null),
    location: window.location,
    referrer: document.referrer,
    replaceUrl: (url) => window.history.replaceState(window.history.state, '', url),
    gpc: nav.globalPrivacyControl === true,
    doNotTrack: nav.doNotTrack === '1',
    displayMode: displayModeOf({
      standaloneMedia: safely(() => window.matchMedia('(display-mode: standalone)').matches, false),
      iosStandalone: nav.standalone,
    }),
    deviceType: deviceTypeOf(nav.userAgent, nav.maxTouchPoints ?? 0),
    now: Date.now,
  };
}

let browserClient: AnalyticsClient | null = null;

function client(): AnalyticsClient | null {
  if (typeof window === 'undefined') return null;
  browserClient ??= createAnalyticsClient(browserDeps());
  return browserClient;
}

/**
 * AnalyticsProvider가 로그인 상태가 정해지거나 바뀔 때마다 부른다(서버 prop과 onAuthStateChange 둘 다).
 * 같은 상태면 아무것도 하지 않는다.
 */
export function syncAnalyticsLogin(loggedIn: boolean, userId?: string | null): void {
  safely(() => {
    client()
      ?.sync(loggedIn, userId)
      .catch(() => {});
  }, undefined);
}

/**
 * 브라우저 이벤트. 첫 화면의 TrackOnMount는 AnalyticsProvider보다 먼저 실행되므로 여기서 클라이언트를 만들고,
 * 보낼지 정해지기 전이면 붙잡아 두었다가 opt-in 뒤에 보낸다(끈 독자·꺼진 환경이면 버린다).
 */
export function track(event: BrowserEvent): void {
  safely(() => client()?.track(event), undefined);
}

/** AnalyticsProvider가 화면이 다시 보일 때 부른다(설치형 PWA를 다시 열거나 탭으로 돌아올 때) */
export function resumeAnalytics(): void {
  safely(() => browserClient?.resume(), undefined);
}

/** 로그아웃 직전에 부른다 — 식별을 끊고 하루 한 번 기록을 지운다 */
export function resetAnalytics(): void {
  safely(() => client()?.reset(), undefined);
}

/** 설정의 "이용 분석 보내지 않기"를 DB에 저장한 뒤 이 기기에 바로 적용한다. 초기화 전이면 아무것도 하지 않는다 */
export function setAnalyticsOptOut(optedOut: boolean): void {
  safely(() => {
    browserClient?.setOptOut(optedOut).catch(() => {});
  }, undefined);
}
