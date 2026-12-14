# PostHog 이용 분석 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 처리방침을 개정해 공고하고, 시행일부터 PostHog로 15개 행동 이벤트와 첫 유입 경로를 수집한다.

**Architecture:** 저장 성공은 서버 API가 `posthog-node`로 응답 뒤에 보내고, DB를 거치지 않는 행동은 브라우저 `posthog-js`가 `/ingest` 프록시로 보낸다. 사람은 본인 전용 테이블 `analytics_settings`의 무작위 `analytics_id`로 알아보고, 같은 테이블의 `opted_out`을 서버·브라우저가 모두 지킨다. 모든 전송은 `lib/analytics/`의 허용 목록·정규화·켜짐 판정을 거친다.

**Tech Stack:** Next.js 16 App Router, React 19, Supabase(Postgres/RLS), `posthog-js`, `posthog-node`, Vitest, PGlite 계약 테스트.

**Spec:** `docs/superpowers/specs/2026-12-11-posthog-analytics-design.md`

## Global Constraints

- PostHog는 Readiary 전용 조직·프로젝트만 쓴다. ArcHive 조직(프로젝트 206317)에는 아무것도 만들거나 보내지 않는다. 키·호스트는 환경변수로만 받는다.
- 호스트는 EU: 수집 `https://eu.i.posthog.com`, 정적 자산 `https://eu-assets.i.posthog.com`.
- 수집은 `VERCEL_ENV === 'production'`이고 키가 있고 `ANALYTICS_EFFECTIVE_AT`(ISO, KST 자정)이 지났을 때만 켠다.
- 보내지 않는 값: 문장·생각·댓글 본문, 책 제목, 검색어, 이메일, 닉네임, Supabase 사용자 ID, 기록·책 ID(이벤트 `uuid` 파생에만 쓰고 속성으로 보내지 않음), 인증·공유 토큰.
- autocapture, 세션 녹화, 히트맵, 설문, 기능 플래그, 자동 `$pageview`·`$pageleave`는 끈다.
- 브라우저 저장은 `persistence: 'localStorage'`만 쓴다. 쿠키를 만들지 않는다.
- 분석이 실패해도 서비스 기능은 그대로 동작한다. 서버 전송은 응답을 막지 않는다(`after()`).
- 처리방침 개정은 한 번 공고하고 시행일을 둘로 나눈다: Vercel 방문 통계는 공고일 + 7일, PostHog는 공고일 + 30일(방침 제11조: 수집 항목이 늘어나는 불리한 변경). 공고일은 PR 1이 프로덕션에 배포된 날이다. 초안 값: 공고 2026-12-15, Vercel 시행 2026-12-22, PostHog 시행 2027-01-14.
- 사용자 문구는 행동과 결과를 말한다. 설정 스위치 이름: "이용 분석 보내지 않기".
- 운영자 계정 이메일·UUID·분석 ID는 저장소·PR·로그에 남기지 않는다.

## Review Focus

- 끄기를 켠 독자가 다른 기기에서 로그인 → 첫 화면부터 아무 이벤트도 나가지 않아야 한다(로그인 직후 DB 값을 읽기 전 경쟁). Task 5에 테스트.
- 로그아웃 뒤 같은 브라우저에서 다른 계정으로 로그인 → 이전 계정의 분석 ID와 섞이지 않아야 한다. Task 5에 테스트.
- 재시도 응답(`replayed`, 기존 댓글 반환, 이미 있는 좋아요 취소) → 이벤트를 보내지 않아야 한다. Task 4에 테스트.
- 초대·공유·기록 상세처럼 경로에 닉네임이나 ID가 든 주소로 처음 들어옴 → 화면 이름만 남아야 한다. Task 2에 테스트.
- PostHog 키가 없거나 PostHog가 응답하지 않음 → 저장 API의 응답 시간과 결과가 바뀌지 않아야 한다. Task 4에 테스트.

---

## PR 1: 처리방침 개정 공고 + Vercel 방문 통계 (Task 1, Task 2, Task 2b)

### Task 1: 처리방침 개정판과 운영 문서

**Files:**

- Modify: `lib/legal/texts.ts` (제1조 6호, 제2조 3호, 제3조 보관, 제5조 8호 신설, 제7조, 부칙, 개정 상수)
- Modify: `lib/legal/archive.ts` (2026-12-13 시행판 보존)
- Create: `app/privacy/2026-12-13/page.tsx`
- Modify: `app/privacy/page.tsx` (지난 판 링크)
- Create: `docs/operations/product-analytics.md`
- Test: `lib/legal/__tests__/privacy-analytics.test.ts`

**Interfaces:**

- Produces: `ANALYTICS_PRIVACY_ANNOUNCED: string`, `ANALYTICS_PRIVACY_EFFECTIVE: string`(한글 날짜), `ANALYTICS_EFFECTIVE_AT: string`(ISO `YYYY-MM-DDT00:00:00+09:00`) in `lib/legal/texts.ts`. 운영 환경변수 `ANALYTICS_EFFECTIVE_AT`과 같은 값이다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { PRIVACY_POLICY, ANALYTICS_EFFECTIVE_AT, ANALYTICS_PRIVACY_ANNOUNCED } from '@/lib/legal/texts';
import { PRIVACY_2026_12_13 } from '@/lib/legal/archive';

it('위탁 목록에 PostHog와 EU 서버를 적는다', () => {
  expect(PRIVACY_POLICY).toMatch(/PostHog, Inc\.\(미국\)[^\n]*이용 분석[^\n]*유럽연합\(독일\)/);
});
it('제7조가 분석 식별자와 거부 방법을 알린다', () => {
  const art7 = PRIVACY_POLICY.split('제7조')[1].split('제8조')[0];
  expect(art7).toContain('이용 분석 보내지 않기');
  expect(art7).not.toContain('인증 세션 쿠키만 사용합니다');
  expect(art7).toContain('광고');
});
it('시행일은 공고일 30일 뒤 KST 자정이다', () => {
  const announced = parseKoreanDate(ANALYTICS_PRIVACY_ANNOUNCED); // 테스트 안의 작은 도우미
  expect(Date.parse(ANALYTICS_EFFECTIVE_AT) - announced).toBe(30 * 86_400_000);
  expect(ANALYTICS_EFFECTIVE_AT).toMatch(/T00:00:00\+09:00$/);
});
it('지난 판(12월 13일 시행)을 글자 그대로 보존한다', () => {
  expect(PRIVACY_2026_12_13).toContain('인증 세션 쿠키만 사용합니다');
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run lib/legal/__tests__/privacy-analytics.test.ts`
Expected: FAIL (`ANALYTICS_EFFECTIVE_AT` 없음)

- [ ] **Step 3: 방침 본문 수정**

  - 기존 `PRIVACY_POLICY`를 `archive.ts`에 `PRIVACY_2026_12_13`으로 옮긴다. 상수는 치환된 문자열이어야 한다(지난 판 페이지들과 같은 방식). `app/privacy/2026-12-13/page.tsx`는 `app/privacy/2026-11-03/page.tsx`를 따른다.
  - 제1조 6호에 추가: 서비스 이용 분석을 위한 무작위 분석 식별자, 화면 열람·버튼·저장 성공 같은 이용 기록, 처음 들어온 경로(광고 캠페인 표시, 이전 사이트의 도메인). 기록 본문·책 제목·검색어·이메일은 포함하지 않는다는 문장.
  - 제2조 3호에 "이용 흐름 분석을 통한 서비스 개선"을 추가한다. 제2조 끝 문단의 법적 근거는 바꾸지 않는다.
  - 제3조에 항 추가: 분석 이용 기록은 PostHog에 수집일로부터 보관 기간(PostHog 무료 요금제 1년) 동안 두고, 탈퇴로 계정을 지울 때 분석 식별자와 이용 기록 삭제를 요청한다는 문장.
  - 제5조에 8호 추가: `PostHog, Inc.(미국) — 서비스 이용 분석. 무작위 분석 식별자, 이용 기록, 처음 들어온 경로, 기기·브라우저 정보. 서버는 유럽연합(독일)에 있으며 IP 주소는 저장하지 않습니다. 이용 시점에 전송됩니다.`
  - 제7조 1항을 "인증 세션 쿠키와, 이용 분석을 위해 브라우저 저장소(localStorage)에 두는 무작위 식별자를 사용합니다. 광고나 광고 목적의 행태 추적에는 쓰지 않습니다."로 바꾸고, 새 항을 추가한다: 설정의 "이용 분석 보내지 않기"로 끌 수 있으며 끈 설정은 계정에 저장돼 다른 기기에서도 지켜진다는 것, 로그인 전에는 브라우저의 추적 방지(Do Not Track·Global Privacy Control) 신호를 보내거나 사이트 데이터를 지워 거부할 수 있다는 것, 꺼도 서비스 이용에 제한이 없다는 것.
  - 제5조 3호(Vercel)에 추가: 쿠키나 식별자 없이 화면별 방문 수·이전 사이트 도메인·광고 캠페인 표시·기기·브라우저·국가를 집계하는 방문 통계(Web Analytics). 제7조에 로그인 전후 모두 추적 방지 신호를 따른다고 적는다.
  - 부칙에 두 줄 추가: 방문 통계에 관한 내용은 `ANALYTICS_PRIVACY_ANNOUNCED` 공고, `VERCEL_ANALYTICS_PRIVACY_EFFECTIVE` 시행. 이용 분석(PostHog)에 관한 내용은 같은 날 공고, `ANALYTICS_PRIVACY_EFFECTIVE` 시행.
  - 추가 상수: `VERCEL_ANALYTICS_PRIVACY_EFFECTIVE`(한글), `VERCEL_ANALYTICS_EFFECTIVE_AT`(ISO). 테스트에 `VERCEL_ANALYTICS_EFFECTIVE_AT - 공고일 = 7일`을 더한다.
  - 개정 안내(`/privacy` 위 안내와 오늘 화면의 한 줄 안내)는 기존 `LEGAL_REVISION` 소비처를 읽고, 약관에는 바뀐 것이 없게 처리방침에만 띄운다. 오늘 화면 안내 기간은 공고일부터 시행일 하루가 끝날 때까지다.

- [ ] **Step 4: 운영 문서 작성** `docs/operations/product-analytics.md`: 이벤트·속성 허용 목록(설계 문서 표 그대로), 켜는 조건과 환경변수 표(`NEXT_PUBLIC_POSTHOG_KEY`, `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `ANALYTICS_EFFECTIVE_AT`), 끄는 절차(키 제거 후 재배포), 운영자 제외 방법(PostHog 코호트, 목록은 저장소 밖), 계정 삭제 연동, PostHog 조직이 ArcHive와 분리돼 있다는 사실, 법적 근거 메모(개인정보 보호법 제30조, 같은 법 시행령 제31조의 자동 수집 장치 기재 사항, 법률 자문 아님).

- [ ] **Step 5: 통과 확인**

Run: `npx vitest run lib/legal && npm run lint`
Expected: PASS

- [ ] **Step 6: 커밋, Draft PR**

```bash
git add lib/legal app/privacy docs/operations/product-analytics.md
git commit -m "docs: 이용 분석을 처리방침에 알리고 시행일을 정한다"
```

PR 1은 운영자가 문안을 검토한 뒤 머지·배포한다. 배포한 날이 공고일과 다르면 세 상수를 함께 고쳐 다시 배포한다.

---

### Task 2: 분석 핵심 모듈(허용 목록·정규화·켜짐 판정) — PR 1에 포함

**Files:**

- Create: `lib/analytics/events.ts`, `lib/analytics/normalize.ts`, `lib/analytics/config.ts`
- Test: `lib/analytics/__tests__/normalize.test.ts`, `lib/analytics/__tests__/config.test.ts`

**Interfaces:**

- Produces:
  - `type AnalyticsEvent` 판별 유니온. 이름과 속성은 설계 문서 표의 15개 그대로: `landing_viewed`, `start_clicked{position: 'hero'|'footer'}`, `signup_started{method: 'email'|'google'}`, `onboarding_completed{method: 'email'|'google'}`, `book_registered{source: 'search'|'barcode'|'manual', nth_book: number}`, `entry_saved{has_quote, has_note, has_page, from_photo: boolean, nth_entry: number}`, `book_finished{has_total_pages: boolean}`, `app_opened{display_mode: 'standalone'|'browser', device_type: 'mobile'|'tablet'|'desktop'}`, `recall_card_opened`, `monthly_excerpt_opened{owner: 'mine'|'friend'}`, `records_exported{scope: 'all'|'book'|'month'}`, `friend_added`, `like_added{target: 'entry'|'excerpt'}`, `comment_added{target: 'entry'|'excerpt'}`, `notification_opened{channel: 'push'|'email', kind?: EmailKind}`.
  - `type EmailKind = 'news'`(닫힌 목록, 지금은 한 값).
  - `screenName(pathname: string): string` — 앱 라우트를 `/books/[id]` 같은 이름으로. 모르는 경로는 `'other'`.
  - `referrerDomain(referrer: string, selfHost: string): string | null` — 같은 사이트·빈 값·파싱 실패는 `null`.
  - `pickUtm(search: string): Partial<Record<'utm_source'|'utm_medium'|'utm_campaign', string>>` — 각 값 64자로 자른다.
  - `entryVia(pathname: string, search: string): 'invite'|'share'|'notification'|'direct'`.
  - `scrubUrl(url: string): string` — 경로는 `screenName`, 쿼리는 UTM만 남긴다.
  - `analyticsActive(env = process.env, now = Date.now()): boolean` — Global Constraints의 세 조건.
  - `analyticsClientConfig(): { key: string; effectiveAt: string } | null` — 브라우저용 `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_VERCEL_ENV`, `NEXT_PUBLIC_ANALYTICS_EFFECTIVE_AT`로 같은 판정.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
expect(screenName('/social/u/책벌레-0421/entry/8f1c…')).toBe('/social/u/[user]/entry/[id]');
expect(screenName('/invite/책벌레-0421')).toBe('/invite/[user]');
expect(screenName('/share/e/8f1c…')).toBe('/share/e/[id]');
expect(screenName('/books/3a2b…')).toBe('/books/[id]');
expect(screenName('/today')).toBe('/today');
expect(screenName('/totally/unknown')).toBe('other');
expect(referrerDomain('https://l.instagram.com/?u=abc', 'www.readiary.net')).toBe('l.instagram.com');
expect(referrerDomain('https://www.readiary.net/today', 'www.readiary.net')).toBeNull();
expect(pickUtm('?utm_source=threads&utm_campaign=dec&email=a@b.c')).toEqual({ utm_source: 'threads', utm_campaign: 'dec' });
expect(entryVia('/invite/x', '')).toBe('invite');
expect(entryVia('/notifications/inbox', '?from=push')).toBe('notification');
expect(scrubUrl('https://www.readiary.net/entry/8f1c?utm_source=x&q=비밀')).toBe('https://www.readiary.net/entry/[id]?utm_source=x');
expect(analyticsActive({ VERCEL_ENV: 'preview', NEXT_PUBLIC_POSTHOG_KEY: 'k', ANALYTICS_EFFECTIVE_AT: '2026-01-01T00:00:00+09:00' })).toBe(false);
expect(analyticsActive({ VERCEL_ENV: 'production', NEXT_PUBLIC_POSTHOG_KEY: 'k', ANALYTICS_EFFECTIVE_AT: '2027-01-01T00:00:00+09:00' }, Date.parse('2026-12-31T23:59:59+09:00'))).toBe(false);
expect(analyticsActive({ VERCEL_ENV: 'production', NEXT_PUBLIC_POSTHOG_KEY: 'k', ANALYTICS_EFFECTIVE_AT: 'garbage' })).toBe(false);
```

`screenName` 테스트는 `lib/routes.ts`의 `APP_ROUTE_PREFIXES` 각 항목이 `'other'`가 아닌 이름을 받는지도 확인한다.

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run lib/analytics` / Expected: FAIL (모듈 없음)
- [ ] **Step 3: 구현** — `screenName`은 라우트 패턴 표(정규식 → 이름)를 위에서부터 맞춘다. `config.ts`는 `lib/email/server.ts`의 `emailConsentAvailable`과 같은 모양이다.
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run lib/analytics` / Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 분석 이벤트 허용 목록과 주소 정규화를 둔다"`

### Task 2b: Vercel Web Analytics 연결 — PR 1에 포함

**Files:**

- Create: `components/analytics/VercelAnalytics.tsx`
- Modify: `app/layout.tsx`
- Test: `lib/analytics/__tests__/vercel.test.ts`

**Interfaces:**

- Consumes: `scrubUrl` (Task 2), `VERCEL_ANALYTICS_EFFECTIVE_AT` (Task 1)
- Produces: `vercelAnalyticsBeforeSend(event: { url: string }, nav?: { doNotTrack?: string | null; globalPrivacyControl?: boolean }): { url: string } | null` in `lib/analytics/vercel.ts` — 추적 방지 신호(`doNotTrack === '1'` 또는 GPC)면 `null`, 아니면 `url`을 `scrubUrl`로 바꾼다.
- `VercelAnalytics`(client): `@vercel/analytics/next`의 `<Analytics beforeSend={...} />`를 감싼다. `app/layout.tsx`는 요청 시각이 `VERCEL_ANALYTICS_EFFECTIVE_AT` 이후이고 `process.env.VERCEL_ENV === 'production'`일 때만 렌더한다.

- [ ] **Step 1: 실패 테스트** — `/entry/8f1c?q=x&utm_source=t` → `/entry/[id]?utm_source=t`, DNT `'1'` → `null`, GPC → `null`.
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run lib/analytics/__tests__/vercel.test.ts` / Expected: FAIL
- [ ] **Step 3: `npm install @vercel/analytics` 후 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build`
- [ ] **Step 5: 커밋** — `git commit -m "feat: 시행일부터 쿠키 없는 방문 통계를 켠다"`
- [ ] **운영자**: PR 1 배포 뒤 Vercel 대시보드 → readiary → Analytics에서 Web Analytics를 켠다. 시행일 뒤 MCP `count_pageviews`로 수신을 확인한다.

## PR 2: 연동 코드 (PR 1 공고 기간에 진행, PostHog 시행 전 머지 가능)

### Task 3: `analytics_settings`·삭제 대기 테이블

**Files:**

- Create: `supabase/migrations/20261212090000_analytics_settings.sql`
- Create: `supabase/tests/analytics_settings_contract.sql`, `supabase/tests/run-analytics-settings-contract.mjs`(기존 `run-*-contract.mjs` 하나를 본떠 파일 이름만 바꾼다)
- Create: `lib/analytics/settings.ts`

**Interfaces:**

- Produces:
  - 테이블 `public.analytics_settings(user_id uuid pk references auth.users on delete cascade, analytics_id uuid not null unique default gen_random_uuid(), opted_out boolean not null default false, updated_at timestamptz not null default now())`.
  - 테이블 `public.analytics_deletion_queue(analytics_id uuid primary key, requested_at timestamptz not null default now(), attempts int not null default 0, last_error_code text)` — 사용자 외래키 없음, `authenticated`·`anon` 권한 없음.
  - RPC `public.ensure_analytics_settings() returns table(analytics_id uuid, opted_out boolean)` — SECURITY DEFINER, `auth.uid()`의 행을 없으면 만들고 돌려준다. 탈퇴 유예 중이면 `opted_out=true`로 취급해 돌려준다.
  - RPC `public.set_analytics_opt_out(p_opted_out boolean) returns void` — 본인 행만 갱신(없으면 만든다), `updated_at=now()`.
  - RPC `public.enqueue_analytics_deletion(p_user uuid) returns void` — service_role 전용. 해당 사용자의 `analytics_id`를 큐에 넣는다(없으면 아무것도 안 함, 중복은 무시).
  - TS: `getAnalyticsIdentity(supabase): Promise<{ analyticsId: string; optedOut: boolean } | null>`(RPC 호출, 실패 시 `null`), `getAnalyticsIdentityFor(userId: string): Promise<{ analyticsId: string; optedOut: boolean } | null>`(서버 service-role, 행이 없으면 만들지 않고 `null`).

- [ ] **Step 1: 실패하는 계약 테스트 작성** (기존 계약 파일의 `t.as_user`, `t.eq` 도우미를 그대로 쓴다)
  - A가 `ensure_analytics_settings()`를 두 번 불러도 같은 `analytics_id`가 나온다.
  - A는 B의 `analytics_settings` 행을 select·update할 수 없다(0행).
  - 친구인 C도 A의 행을 읽을 수 없다.
  - `set_analytics_opt_out(true)` 뒤 A의 `ensure` 결과 `opted_out = true`.
  - `authenticated`로 `analytics_deletion_queue`를 select하면 권한 오류.
  - `enqueue_analytics_deletion(A)` 뒤 auth 사용자 A를 지워도 큐 행이 남는다.
- [ ] **Step 2: 실패 확인** — Run: `node supabase/tests/run-analytics-settings-contract.mjs` / Expected: FAIL
- [ ] **Step 3: 마이그레이션 작성**: RLS 켜기, 본인 select 정책만, 직접 insert/update/delete 정책 없음(RPC로만 쓴다), 함수 `search_path` 고정, `revoke all ... from anon`.
- [ ] **Step 4: 통과 확인** — Run: `npm run test:db` / Expected: 모든 계약 통과
- [ ] **Step 5: `lib/analytics/settings.ts` 작성**(서버 전용 표시: 다른 서버 모듈처럼 `typeof window` 가드)
- [ ] **Step 6: 커밋** — `git commit -m "feat: 분석 식별자와 끄기 설정을 본인만 보는 테이블에 둔다"`

프로덕션 적용은 PR 머지 뒤 운영자 승인을 받아 Supabase MCP `apply_migration`으로 한다(막히면 SQL Editor).

### Task 4: 서버 전송과 8개 서버 이벤트

**Files:**

- Create: `lib/analytics/server.ts`
- Modify: `app/api/onboarding/route.ts`, `app/api/books/new/route.ts`, `app/api/entries/new/route.ts`, `app/api/export/route.ts`, `app/api/friends/accept/route.ts`, `app/api/likes/route.ts`, `app/api/monthly-excerpts/[id]/likes/route.ts`, `app/api/comments/route.ts`, `app/api/monthly-excerpts/[id]/comments/route.ts`
- Test: `lib/analytics/__tests__/server.test.ts`, 각 라우트의 기존 `__tests__`에 케이스 추가

**Interfaces:**

- Consumes: `AnalyticsEvent`, `analyticsActive` (Task 2), `getAnalyticsIdentityFor` (Task 3)
- Produces: `trackServer(userId: string, event: ServerEvent, opts: { dedupeKey: string }): void` — 즉시 돌아온다. 내부에서 `after()`로 실행: 켜짐 판정 → 식별 조회 → `optedOut`이면 종료 → `posthog-node`로 `capture({ distinctId: analyticsId, event, properties, uuid: uuidv5(dedupeKey, NAMESPACE) })` → `await client.shutdown()`. 모든 예외는 삼키고 `console.warn('analytics_capture_failed', event.name)`만 남긴다. `ServerEvent`는 `AnalyticsEvent` 중 서버 8개.
  - `posthog-node` 설정: `host: 'https://eu.i.posthog.com'`, `flushAt: 1`, `flushInterval: 0`, `disableGeoip: true`.
  - `dedupeKey`: 만들어진 행의 ID(`entry:<id>`, `book:<user_book_id>`, `comment:<id>`, `like:<id>`, `friend:<friendship id>:<userId>`, `onboarding:<userId>`, `export:<userId>:<scope>:<분 단위 시각>`).

- [ ] **Step 1: `trackServer` 실패 테스트** (`posthog-node`·`next/server`의 `after`·`getAnalyticsIdentityFor`를 `vi.mock`)
  - 켜짐이고 `optedOut=false` → `capture` 1회, `distinctId`가 분석 ID, 속성에 Supabase 사용자 ID 없음.
  - `optedOut=true` → `capture` 0회.
  - `analyticsActive=false` → 식별 조회도 하지 않음.
  - `capture`가 throw → `trackServer`는 throw하지 않음.
  - 같은 `dedupeKey` 두 번 → 같은 `uuid`.
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run lib/analytics/__tests__/server.test.ts` / Expected: FAIL
- [ ] **Step 3: `npm install posthog-node uuid` 후 구현**(이미 `uuid`가 있으면 추가하지 않는다)
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 라우트 연결 — 각 라우트 테스트에 먼저 케이스를 추가하고(새로 만듦 → `trackServer` 1회, 재시도·실패 → 0회) 실패를 확인한 뒤 연결한다.**
  - `entries/new`: 새로 만든 분기(`{ id: created.id }`)에서만. `replayed: true` 분기에서는 보내지 않음. `nth_entry`는 본인 기록 수 `count`(head), `from_photo`는 요청 본문에 이미 있는 사진 경로 표시가 없으면 `false`.
  - `books/new`: RPC 결과 `replayed === false`일 때만. `source`는 요청 본문의 기존 경로 값에서, 없으면 `'manual'`.
  - `onboarding`: 프로필을 새로 만든 응답에서만. `method`는 `user.app_metadata.provider === 'google' ? 'google' : 'email'`.
  - `likes`(기록)·`monthly-excerpts/[id]/likes`: insert 분기에서만, 삭제(취소) 분기에서는 보내지 않음.
  - `comments`·`monthly-excerpts/[id]/comments`: 새 insert에서만, 기존 댓글 반환 분기에서는 보내지 않음.
  - `friends/accept`: 성공 시 수락한 사람과 요청한 사람 각각에게(두 번 호출, 각자 `optedOut` 판정).
  - `export`: 200 응답을 만들 때 `scope`와 함께.
- [ ] **Step 6: 통과 확인** — Run: `npm test` / Expected: PASS
- [ ] **Step 7: 커밋** — `git commit -m "feat: 저장이 실제로 성공한 행동을 서버에서 센다"`

### Task 5: 브라우저 클라이언트(초기화·식별·끄기·첫 유입·앱 열기·알림 유입)

**Files:**

- Create: `lib/analytics/client.ts`, `components/analytics/AnalyticsProvider.tsx`
- Modify: `app/layout.tsx` (Provider 감싸기), `next.config.ts` (rewrites), `lib/pwa/runtime-caching.ts`(`/ingest`가 NetworkOnly인지 확인만, 필요 시 수정), 로그아웃 경로 4곳(`components/settings/SettingsScreen.tsx`, `components/settings/AccountDeletionSheet.tsx`, `components/settings/PasswordChange.tsx`, `app/update-password/page.tsx`)
- Test: `lib/analytics/__tests__/client.test.ts`

**Interfaces:**

- Consumes: Task 2 전부, RPC `ensure_analytics_settings` (Task 3)
- Produces:
  - `track(event: BrowserEvent): void` — 초기화 전이면 큐에 넣지 않고 버린다. `BrowserEvent`는 브라우저 7개.
  - `resetAnalytics(): void` — `posthog.reset()`과 하루 한 번 기록 키 삭제. 로그아웃 4곳에서 `signOut` 직전에 부른다.
  - `<AnalyticsProvider loggedIn: boolean>` — 루트 레이아웃이 이미 계산하는 로그인 여부를 받는다.
- 초기화 값: `api_host: '/ingest'`, `ui_host: 'https://eu.posthog.com'`, `persistence: 'localStorage'`, `autocapture: false`, `capture_pageview: false`, `capture_pageleave: false`, `disable_session_recording: true`, `disable_surveys: true`, `advanced_disable_flags: true`, `respect_dnt: true`, `opt_out_capturing_by_default: true`(식별 확인 뒤에만 opt-in), `before_send`에서 `$current_url`·`$referrer`·`$pathname`을 `scrubUrl`·`referrerDomain`·`screenName`으로 바꾸고 `$ip` 제거. GPC(`navigator.globalPrivacyControl === true`)면 초기화하지 않는다.
- 흐름:
  - 비로그인: 초기화 → `opt_in_capturing()` → 첫 유입 속성을 `$set_once`로(`pickUtm`, `referrerDomain`, `screenName`, `entryVia`).
  - 로그인: 초기화(opt-out 상태로) → `ensure_analytics_settings` → `optedOut`이면 `opt_out_capturing()`으로 끝 → 아니면 현재 distinct ID가 다른 분석 ID에 묶여 있으면 `reset()` → `identify(analyticsId, {}, { signup_month })` → `opt_in_capturing()` → 같은 날(KST) 첫 열림이면 `app_opened`. 하루 한 번 키는 `localStorage['ra:app_opened']`에 `analyticsId:YYYY-MM-DD`.
  - 주소에 `from=push` 또는 `from=email&kind=news`가 있으면 `notification_opened`를 보내고 `history.replaceState`로 해당 쿼리만 지운다.
- `next.config.ts` rewrites: `/ingest/static/:path*` → `https://eu-assets.i.posthog.com/static/:path*`, `/ingest/:path*` → `https://eu.i.posthog.com/:path*`. `skipTrailingSlashRedirect: true`.

- [ ] **Step 1: 실패 테스트** (`posthog-js` mock, 저장소와 `fetch`는 가짜)
  - 로그인 + `optedOut=true` → `opt_in_capturing`·`capture`·`identify` 0회.
  - `ensure` 응답 전에 `track('recall_card_opened')` → 보내지지 않음(opt-out 기본값).
  - 이전 분석 ID X로 식별된 브라우저에서 Y로 로그인 → `reset` 후 `identify(Y)`.
  - 같은 날 두 번 초기화 → `app_opened` 1회, 다음 날 → 1회 더.
  - `?from=push` → `notification_opened{channel:'push'}` 1회, `kind` 없음. `?from=email&kind=evil` → `kind` 없음.
  - GPC 켜짐 → `init` 0회.
  - `before_send`가 `/entry/8f1c?q=x`를 `/entry/[id]`로 바꿈.
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run lib/analytics/__tests__/client.test.ts` / Expected: FAIL
- [ ] **Step 3: `npm install posthog-js` 후 구현.** `client.ts`는 순수 흐름(주입 가능한 posthog·storage·location), Provider는 `useEffect`로 한 번 호출하는 얇은 래퍼.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: PASS, 빌드 성공
- [ ] **Step 5: 커밋** — `git commit -m "feat: 브라우저 분석을 끄기 설정과 함께 연결한다"`

### Task 6: 브라우저 이벤트 6개 연결

**Files:**

- Create: `components/analytics/TrackLink.tsx` (Next `Link`를 감싸 클릭 시 `track` 후 이동하는 client component), `components/analytics/TrackOnMount.tsx` (마운트 시 한 번 `track`)
- Modify: `components/landing/Landing.tsx` (63·224행 시작하기 → `TrackLink` `start_clicked{position:'hero'|'footer'}`, 랜딩에 `TrackOnMount landing_viewed`), `app/signup/page.tsx`·`app/signup/email/page.tsx`(가입 방식 선택 시 `signup_started`), `components/books/MarkAsFinishedButton.tsx`(쓰기가 실제로 행을 바꾼 경우에만 `book_finished`), `components/today/RecallSlip.tsx`(덮는 링크를 `TrackLink recall_card_opened`), 달의 발췌집 열람 화면(`MonthlyExcerptReader`·`MonthlyExcerptOwnerView`에 `TrackOnMount monthly_excerpt_opened{owner}`)
- Test: `components/analytics/__tests__/track-components.test.ts`, `components/books/__tests__/`에 완독 케이스

**Interfaces:**

- Consumes: `track(event: BrowserEvent)` (Task 5)

- [ ] **Step 1: 실패 테스트** — 완독: 이미 완독인 책(쓰기 결과 0행) → `track` 0회, 새로 완독 → `book_finished{has_total_pages}` 1회. `TrackOnMount` 리렌더 → 1회.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 연결.** `RecallSlip`은 서버 컴포넌트이므로 링크만 client로 바꾼다. 링크의 `aria-label`·포커스 스타일은 그대로 둔다.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint`
- [ ] **Step 5: 커밋** — `git commit -m "feat: 랜딩·가입·완독·회상·발췌집 열람을 센다"`

### Task 7: 설정의 "이용 분석 보내지 않기"

**Files:**

- Create: `components/settings/AnalyticsSettings.tsx`
- Modify: `components/settings/SettingsScreen.tsx` (알림 구역 아래 `SettingsSection id="analytics" title="이용 분석"`), `components/settings/Sections.tsx`의 `SETTINGS_TOC`
- Test: `components/settings/__tests__/analytics-settings.test.ts`

**Interfaces:**

- Consumes: RPC `ensure_analytics_settings`, `set_analytics_opt_out` (Task 3), `resetAnalytics`·posthog opt 함수 (Task 5)
- 동작: 스위치를 켜면 `set_analytics_opt_out(true)` 성공 뒤 `opt_out_capturing()`. 끄면 `set_analytics_opt_out(false)` 성공 뒤 `opt_in_capturing()`. 저장 실패 시 스위치를 되돌리고 "저장하지 못했어요. 다시 시도해 주세요."를 보인다. 설명: "켜면 이 계정의 이용 기록을 Readiary 개선을 위한 분석에 보내지 않아요. 다른 기기에서도 지켜져요." 아래에 처리방침 제7조 링크.
- 스위치는 기존 설정 화면의 토글 컴포넌트와 문법을 쓴다(새 색·그림자 없음, 키보드로 조작 가능).

- [ ] **Step 1: 실패 테스트** — 저장 성공 → `opt_out_capturing` 1회, 저장 실패 → 스위치 원래 값, `opt_out_capturing` 0회.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint`
- [ ] **Step 5: 화면 검증** — 모바일 폭(390px)·데스크톱, 라이트·다크, 키보드(Tab·Space)로 켜고 끄기, 저장 실패 상태. 결과를 PR에 적는다.
- [ ] **Step 6: 커밋** — `git commit -m "feat: 설정에서 이용 분석을 끌 수 있게 한다"`

### Task 8: 계정 삭제 연동과 푸시 유입 표시

**Files:**

- Create: `lib/analytics/deletion.ts`
- Modify: `app/api/cron/account-deletion/route.ts`, `worker/index.js`
- Test: `lib/analytics/__tests__/deletion.test.ts`, `app/api/cron/account-deletion/__tests__/`에 케이스, `lib/push/__tests__/worker.test.ts`

**Interfaces:**

- Consumes: RPC `enqueue_analytics_deletion`, 테이블 `analytics_deletion_queue` (Task 3)
- Produces: `processAnalyticsDeletionQueue(db: SupabaseClient, budgetMs: number): Promise<{ deleted: number; failed: number }>` — 큐를 `requested_at` 순으로 최대 50행 읽고, 각 `analytics_id`에 대해 PostHog `POST https://eu.posthog.com/api/projects/${POSTHOG_PROJECT_ID}/persons/bulk_delete/` (`{ distinct_ids: [id], delete_events: true }`, `Authorization: Bearer ${POSTHOG_PERSONAL_API_KEY}`) → 2xx면 행 삭제, 아니면 `attempts+1`, `last_error_code=<HTTP 상태>`. 키가 없으면 아무것도 하지 않고 `{0,0}`.
- `purgeUser`: `record_account_purge` 다음, `deleteUser` 전에 `enqueue_analytics_deletion(uid)`를 부른다. 실패하면 `'failed'`(다음 실행에서 재시도, 기존 규칙과 같음).
- `GET`: 계정 처리 뒤, `prune_account_purges` 전에 남은 시간 안에서 `processAnalyticsDeletionQueue`. 큐 실패는 응답의 `analytics_failed`로 따로 세고 전체 상태 코드에는 반영하지 않는다(계정 삭제 결과와 분리).
- `worker/index.js`: 고정 주소를 `'/notifications/inbox?from=push'`로만 바꾼다. 푸시 내용의 주소로 이동하지 않는 원칙과 그 주석은 유지.

- [ ] **Step 1: 실패 테스트** — 2xx → 행 삭제, 500 → `attempts` 증가·행 유지, 키 없음 → `fetch` 0회. `purgeUser`에서 `enqueue` 실패 → `deleteUser` 0회. 워커가 여는 주소가 `/notifications/inbox?from=push`.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run test:db && npm run lint && npm run build`
- [ ] **Step 5: 커밋** — `git commit -m "feat: 탈퇴한 독자의 분석 기록 삭제를 요청하고 푸시 유입을 표시한다"`

### Task 9: 운영 준비와 시행일 확인 (운영자와 함께)

- [ ] PostHog에서 Readiary 전용 조직·프로젝트를 만든다(EU, 시간대 Asia/Seoul). 프로젝트 설정: IP 익명화, autocapture·녹화·히트맵·웹 바이탈·콘솔 로그 끔. 만든 뒤 MCP로 프로젝트 ID와 조직이 ArcHive가 아닌지 확인한다.
- [ ] 조직의 요금제 화면에서 이벤트 보관 기간을 확인한다. 처리방침 제3조에 적은 기간(1년)과 다르면 PR 1 문안을 고친다. 이 확인은 PR 1 머지 전에 한다.
- [ ] 사람 삭제 권한만 있는 개인 API 키를 만든다.
- [ ] Vercel Production 환경변수: `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_VERCEL_ENV`는 Vercel 시스템 변수 노출 확인, `ANALYTICS_EFFECTIVE_AT`·`NEXT_PUBLIC_ANALYTICS_EFFECTIVE_AT`(Task 1 값), `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`. Preview·Development에는 넣지 않는다.
- [ ] 마이그레이션 프로덕션 적용, PR 2 머지·배포.
- [ ] 시행일 전: 프로덕션에서 `/ingest` 요청이 0건인지 브라우저 네트워크로 확인.
- [ ] 시행일 뒤: 운영자 계정으로 15개 이벤트를 한 번씩 일으키고 PostHog에서 수신·속성 확인(본문·이메일·ID 없음). 운영자 3계정의 분석 ID로 내부 사용자 코호트를 만들고 테스트 계정 필터를 켠다. 끄기 스위치를 켠 뒤 이벤트 0건 확인.
- [ ] 1주 뒤 대시보드: 유입→가입→첫 기록 퍼널(채널별), 첫 기록 후 재기록 retention, `app_opened` stickiness·lifecycle. 분모·기간·표본 수를 표시한다.
- [ ] 노션 이슈 두 개의 상태와 결과를 갱신한다.
