import type { Metadata } from 'next';

/** 검색과 미리보기가 기준으로 삼는 주소 — readiary.net과 *.vercel.app 별칭으로 열려도 여기를 가리킨다 */
export const SITE_URL = 'https://www.readiary.net';
export const SITE_NAME = 'Readiary';
/** 공유 이미지에 적는 주소 — 이미지만 받은 사람도 어디서 왔는지 찾아올 수 있게 */
export const SITE_DOMAIN = 'readiary.net';
export const SITE_TITLE = 'Readiary | 당신의 독서 일기';
export const SITE_DESCRIPTION = '하루하루의 독서를 기록하고, 친구들과 공유하세요.';

/** 검색에 올리는 공개 화면 — sitemap.xml에 싣고, 화면마다 같은 주소를 canonical로 적는다 */
export const INDEXED_PATHS = ['/', '/signup', '/terms', '/privacy', '/copyright'] as const;

type PageMeta = { title: string; description: string; path: string };

/** app/opengraph-image.tsx가 그리는 사이트 기본 미리보기 그림 */
const SITE_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: 'Readiary — 읽은 자리에 한 장 겹쳐 두세요',
};

/**
 * 공개 화면 한 장의 제목·설명·기준 주소·링크 미리보기를 한 번에 적는다.
 * openGraph는 화면에서 다시 적으면 루트 레이아웃 값을 통째로 덮는다 — 사이트 이름·언어·그림까지 여기서 함께 적는다
 * (그림을 빼면 루트의 opengraph-image가 하위 화면에는 붙지 않는 것을 빌드 결과로 확인했다).
 */
export function pageMetadata({ title, description, path }: PageMeta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: 'ko_KR',
      url: path,
      title,
      description,
      images: [SITE_IMAGE],
    },
    twitter: { card: 'summary_large_image', title, description, images: [SITE_IMAGE] },
  };
}

/**
 * 첫 화면에 싣는 구조화 데이터(JSON-LD) — 검색 서비스가 결과에 붙일 사이트 이름과 운영 주체를 알린다.
 * script 안에 그대로 넣으므로 '<'를 풀어 써서 태그가 끊기지 않게 한다.
 */
export function siteJsonLd(): string {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: 'ko-KR',
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icons/icon-512x512-v2.png`,
      },
    ],
  };
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

/** 검색 결과에 올리지 않는 화면(링크로만 닿는 공유·계정 절차) */
export const NO_INDEX: NonNullable<Metadata['robots']> = { index: false, follow: false };

/** 검색 서비스 소유 확인 태그 — 값이 있을 때만 싣는다. Google은 도메인으로 이미 확인돼 있다 */
export function siteVerification(
  env: Record<string, string | undefined> = process.env
): Metadata['verification'] {
  const google = env.GOOGLE_SITE_VERIFICATION?.trim();
  const naver = env.NAVER_SITE_VERIFICATION?.trim();
  if (!google && !naver) return undefined;
  return {
    ...(google ? { google } : {}),
    ...(naver ? { other: { 'naver-site-verification': naver } } : {}),
  };
}
