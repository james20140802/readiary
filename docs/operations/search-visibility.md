# 검색 노출 운영

Readiary에는 사이트 전체를 검색에서 막는 스위치가 없다. 검색에 올릴 화면과 올리지 않을 화면을 코드가 정하고, 사람은 Search Console과 네이버 서치어드바이저에 사이트맵을 낸다.

## 무엇이 검색에 올라가나

| 화면 | 검색 | 근거 |
| --- | --- | --- |
| `/`, `/signup`, `/terms`, `/privacy` | 올린다 | `lib/site.ts`의 `INDEXED_PATHS` → `sitemap.xml`, 화면마다 canonical |
| `/login` | 막지 않는다(사이트맵에는 없음) | 자기 제목·canonical |
| `/signup/email` | `/signup`으로 모은다 | canonical이 `/signup` |
| `/share/e/[id]`와 그 미리보기 그림 | 올리지 않는다 | `noindex, nofollow`, 그림은 `X-Robots-Tag: noindex` |
| `/invite/…`, `/email/unsubscribe`, 지난 판 약관·처리방침, `/reset-password`, `/update-password`, 404 | 올리지 않는다 | `noindex` |
| 로그인 뒤 화면, `/onboarding`, `/api`, `/auth`, `/ingest` | 긁지 않는다 | `robots.txt` |
| `*.vercel.app` 별칭으로 연 모든 화면 | 올리지 않는다 | `next.config.ts`의 `X-Robots-Tag: noindex` |

공유 문장(`/share/e/[id]`)은 링크를 받은 사람이 읽는 화면이다. 약관 제6조 4항은 "링크를 아는 사람이면 누구나 볼 수 있다"까지만 약속하므로, 닉네임과 문장이 검색 결과에 뜨지 않게 한다. 링크 미리보기(카카오톡 등)는 그대로 뜬다.

## 지켜야 할 것

- `noindex` 화면을 `robots.txt`로 막지 않는다. 막으면 검색 로봇이 `noindex`를 읽지 못해, 다른 곳에 걸린 링크만으로 주소가 검색에 남을 수 있다. `app/__tests__/seo.test.ts`가 확인한다.
- 기준 주소는 `https://www.readiary.net` 하나다(`lib/site.ts`의 `SITE_URL`). 루트 레이아웃에는 canonical을 두지 않는다 — 하위 화면이 물려받아 첫 화면을 가리키게 된다.
- 검색에 올릴 공개 화면을 새로 만들면 `pageMetadata`로 제목·설명·canonical·미리보기를 적고 `INDEXED_PATHS`에 더한다. 로그인 뒤 화면은 `lib/routes.ts`의 `APP_ROUTE_PREFIXES`에 더하면 `robots.txt`에도 들어간다.
- 화면에서 `openGraph`를 다시 적으면 루트 값이 통째로 덮여 미리보기 그림도 빠진다. `pageMetadata`를 쓰거나 그림을 함께 적는다.

## 구조화 데이터

첫 화면(`/`)에만 JSON-LD를 싣는다(`lib/site.ts`의 `siteJsonLd`). `WebSite`와 `Organization` 두 가지로, 검색 결과에 붙는 사이트 이름을 Readiary로 알린다. 이름·주소는 `SITE_NAME`·`SITE_URL`을 따른다. 사이트 안 검색 화면이 공개돼 있지 않으므로 `SearchAction`은 넣지 않는다.

## 사람이 하는 일

1. 배포 뒤 `https://www.readiary.net/robots.txt`와 `/sitemap.xml`이 열리는지 확인한다.
2. Google Search Console에 `https://www.readiary.net/sitemap.xml`을 낸다.
3. 네이버 서치어드바이저에 사이트를 등록한다. 소유 확인을 HTML 태그로 하면, 받은 값을 Vercel Production 환경 변수 `NAVER_SITE_VERIFICATION`에 넣고 다시 배포한다(값만 넣는다, 태그 전체가 아니다). 확인 뒤 같은 사이트맵 주소를 낸다.
4. Google도 태그로 확인해야 하면 `GOOGLE_SITE_VERIFICATION`을 같은 방식으로 쓴다. 2026-12 기준 Search Console은 이미 readiary.net을 보고 있다.

## 확인 이력

- 2026-12-16: 로컬 프로덕션 빌드(`next start`, 더미 환경값)에서 `robots.txt`·`sitemap.xml`, 다섯 공개 화면의 canonical·og·twitter 태그, 기본 미리보기 그림(200, PNG), `Host: readiary-psi.vercel.app` 요청의 `X-Robots-Tag: noindex`를 확인했다. 실제 공유 문장 화면과 프로덕션 응답, 카카오톡·X 미리보기는 확인하지 않았다.
- 2026-12-18: 로컬 프로덕션 빌드에서 첫 화면 HTML에 JSON-LD가 한 번 실리고 JSON으로 읽히는 것을 확인했다. Google 리치 결과 테스트와 실제 검색 결과의 사이트 이름 반영은 확인하지 않았다.
