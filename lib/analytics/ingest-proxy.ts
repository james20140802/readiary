/**
 * 같은 오리진의 /ingest 요청을 PostHog EU로 넘기는 규칙 — app/ingest/[...path]/route.ts가 쓴다.
 *
 * next.config의 외부 rewrite는 브라우저 요청 헤더를 그대로 넘겨 로그인 쿠키(Supabase 세션·갱신 토큰)와
 * x-forwarded-for(IP)가 PostHog로 갔다. 여기서는 허용한 헤더만 넘기고, 응답의 쿠키는 돌려주지 않는다.
 */

const INGEST_HOST = 'https://eu.i.posthog.com';
const ASSET_HOST = 'https://eu-assets.i.posthog.com';
const PREFIX = '/ingest/';

/** 요청 쪽: 본문 해석과 브라우저 종류 판별에 필요한 것만. 쿠키·인증·IP·리퍼러·오리진은 넘기지 않는다 */
const REQUEST_HEADERS = ['content-type', 'content-encoding', 'user-agent', 'accept'];

/**
 * 응답 쪽: 본문 해석과 캐시에 필요한 것만. set-cookie는 돌려주지 않는다.
 * content-encoding·content-length는 뺀다 — fetch가 이미 압축을 풀어 본문과 맞지 않는다.
 */
const RESPONSE_HEADERS = ['content-type', 'cache-control', 'etag', 'last-modified', 'expires'];

/** `/ingest/<path>?<query>` → PostHog 주소. `/ingest/` 밖이면 null */
export function ingestTarget(url: URL): string | null {
  if (!url.pathname.startsWith(PREFIX)) return null;
  const rest = url.pathname.slice(PREFIX.length - 1); // 앞의 /는 남긴다
  const host = /^\/(static|array)\//.test(rest) ? ASSET_HOST : INGEST_HOST;
  return `${host}${rest}${url.search}`;
}

function pick(source: Headers, names: readonly string[]): Headers {
  const out = new Headers();
  for (const name of names) {
    const value = source.get(name);
    if (value !== null) out.set(name, value);
  }
  return out;
}

export function forwardRequestHeaders(headers: Headers): Headers {
  return pick(headers, REQUEST_HEADERS);
}

export function forwardResponseHeaders(headers: Headers): Headers {
  return pick(headers, RESPONSE_HEADERS);
}
