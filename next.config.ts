import type { NextConfig } from 'next';
import withPWA from 'next-pwa';
import { buildRuntimeCaching } from './lib/pwa/runtime-caching';
import { LEGACY_REDIRECTS, TRAILING_SLASH_REDIRECT } from './lib/routes';

const nextConfig: NextConfig = {
  // posthog-js는 /ingest/e/처럼 끝에 /를 붙여 보낸다. Next 기본 동작은 이를 308로 돌려보내 이벤트마다 요청이
  // 두 번이 되므로 끄고, /ingest/ 밖의 주소는 redirects의 TRAILING_SLASH_REDIRECT로 전처럼 / 없는 주소로 보낸다.
  skipTrailingSlashRedirect: true,
  // 옛 /protected 주소는 proxy보다 먼저 새 주소로 영구 이동한다 — lib/routes.ts
  async redirects() {
    return [...LEGACY_REDIRECTS, TRAILING_SLASH_REDIRECT];
  },
  // 같은 화면이 *.vercel.app 별칭으로도 열린다 — 검색에는 www.readiary.net 하나만 남긴다
  async headers() {
    return [
      // 다른 사이트가 Readiary 화면을 프레임에 넣어 누르게 만들지 못하게 하고, 파일 종류 추측과 바깥으로 나가는 주소 노출을 줄인다
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: '.*\\.vercel\\.app' }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'search1.kakaocdn.net',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 't1.daumcdn.net',
        pathname: '/**',
      },
    ],
  },

  outputFileTracingIncludes: {
    '/share/e/[entry_id]/opengraph-image': ['./app/fonts/MaruBuri-Regular.woff'],
    '/opengraph-image': ['./app/fonts/MaruBuri-Regular.woff'],
  },
};

const pwaConfig = withPWA({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  // 화면(HTML)·RSC·/api·Supabase 응답은 기기에 캐시하지 않고 화면 파일만 캐시한다 — 개인정보처리방침 제7조 3항
  runtimeCaching: buildRuntimeCaching(process.env.NEXT_PUBLIC_SUPABASE_URL),
  // next-pwa 는 기본으로 시작 URL(/)만 따로 NetworkFirst 'start-url' 캐시에 넣는 규칙을 runtimeCaching 맨 앞에
  // 끼워 넣는다. 로그인 상태의 / 는 proxy.ts 가 대시보드로 보내므로 그 규칙이 개인화 응답을 잡을 수 있어 끈다 —
  // / 는 위 규칙(isPersonalizedSameOriginRequest)이 NetworkOnly 로 처리한다.
  cacheStartUrl: false,
  dynamicStartUrl: false,
  // 바코드 판독기(ZXing wasm, 약 1MB)는 "바코드로 찾기"를 처음 쓸 때만 받는다 — 설치 때 모두에게 미리 받지 않는다
  buildExcludes: [/\.wasm$/],
});

export default pwaConfig(nextConfig);
