import type { NextConfig } from 'next';
import withPWA from 'next-pwa';
import { buildRuntimeCaching } from './lib/pwa/runtime-caching';
import { LEGACY_REDIRECTS } from './lib/routes';

const nextConfig: NextConfig = {
  // 이용 분석(posthog-js)은 같은 오리진의 /ingest로 보내고 여기서 PostHog EU로 넘긴다 — 설계 「보내는 방식」
  async rewrites() {
    return [
      {
        source: '/ingest/static/:path*',
        destination: 'https://eu-assets.i.posthog.com/static/:path*',
      },
      { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*' },
    ];
  },
  // PostHog API 경로는 끝의 /를 그대로 받아야 한다
  skipTrailingSlashRedirect: true,
  // 옛 /protected 주소는 proxy보다 먼저 새 주소로 영구 이동한다 — lib/routes.ts
  async redirects() {
    return [...LEGACY_REDIRECTS];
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
