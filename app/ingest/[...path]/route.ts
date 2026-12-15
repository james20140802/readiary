import { analyticsActive } from '@/lib/analytics/config';
import {
  forwardRequestHeaders,
  forwardResponseHeaders,
  ingestTarget,
} from '@/lib/analytics/ingest-proxy';

/**
 * 이용 분석(posthog-js) 전달 — 브라우저는 같은 오리진의 /ingest로 보내고 여기서 PostHog EU로 넘긴다.
 * 로그인 쿠키·인증 헤더·IP 헤더는 넘기지 않고, PostHog의 쿠키는 돌려주지 않는다(lib/analytics/ingest-proxy.ts).
 * 이용 분석이 꺼져 있으면(개발·프리뷰·시행 전·키 없음) 아무것도 넘기지 않는다.
 * proxy.ts의 matcher 밖이고, PWA는 /ingest/를 캐시하지 않는다(lib/pwa/runtime-caching.ts).
 */
export const dynamic = 'force-dynamic';

async function forward(req: Request): Promise<Response> {
  const target = analyticsActive() ? ingestTarget(new URL(req.url)) : null;
  if (!target) return new Response(null, { status: 404 });

  const init: RequestInit = {
    method: req.method,
    headers: forwardRequestHeaders(req.headers),
    redirect: 'manual',
    cache: 'no-store',
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') init.body = await req.arrayBuffer();

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch {
    return new Response(null, { status: 502 });
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: forwardResponseHeaders(upstream.headers),
  });
}

export { forward as GET, forward as POST, forward as OPTIONS };
