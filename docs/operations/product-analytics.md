# 방문 통계와 이용 분석

운영자는 홍보 채널별 방문과, 독자가 첫 기록과 다음 기록까지 이어가는지를 볼 수 있다. 기록 본문·책 제목·검색어·이메일은 어디에도 보내지 않는다.

설계: [PostHog 이용 분석 설계](../superpowers/specs/2026-12-11-posthog-analytics-design.md). 계획: [구현 계획](../superpowers/plans/2026-12-12-posthog-analytics.md).

## 두 단계

| 단계        | 도구                  | 시행                    | 보는 것                                                            |
| ----------- | --------------------- | ----------------------- | ------------------------------------------------------------------ |
| 방문 통계   | Vercel Web Analytics  | 2026-12-22 (공고 7일)   | 화면별 방문 수, 유입 사이트 도메인, UTM, 기기·브라우저·국가(집계) |
| 이용 분석   | PostHog (EU)          | 2027-01-14 (공고 30일)  | 사람 단위 흐름: 유입 → 가입 → 첫 기록 → 재기록, 이용 빈도, 이탈    |

공고일 2026-12-15. 처리방침 개정 PR이 프로덕션에 실린 날이 공고일이다. 배포가 늦어지면 `lib/legal/texts.ts`의 공고일·두 시행일·`PRIVACY_REVISION.noticeUntil`과 아래 환경변수를 함께 미룬다.

방문 통계를 7일 공고로 본 근거: Vercel은 이미 위탁 사업자로 알렸고 접속 정보를 처리한다. Web Analytics는 쿠키나 브라우저 저장 식별자 없이 집계만 한다. 이용 분석은 기본으로 켜지는 수집이 늘어나 처리방침 제11조의 불리한 변경으로 보고 30일 공고한다.

## 켜는 조건

방문 통계는 프로덕션(`VERCEL_ENV=production`)이고 시행 시각(`VERCEL_ANALYTICS_EFFECTIVE_AT`, 코드 상수)이 지났을 때만 스크립트를 싣는다. 브라우저의 Do Not Track·Global Privacy Control 신호가 있으면 보내지 않는다. 화면 주소의 기록·책·사용자 번호와 UTM 외 쿼리는 지운 뒤 보낸다.

이용 분석(PostHog)은 프로덕션이고 키가 있고 `ANALYTICS_EFFECTIVE_AT`이 지났을 때만 켠다. 서버는 `VERCEL_ENV`, 브라우저는 `NEXT_PUBLIC_VERCEL_ENV`로 프로덕션을 판정한다(`lib/analytics/config.ts`).

| 환경변수                              | 어디              | 값                                   |
| ------------------------------------- | ----------------- | ------------------------------------ |
| `NEXT_PUBLIC_POSTHOG_KEY`             | Production        | Readiary 전용 PostHog 프로젝트 키    |
| `ANALYTICS_EFFECTIVE_AT`              | Production        | `2027-01-14T00:00:00+09:00`          |
| `NEXT_PUBLIC_ANALYTICS_EFFECTIVE_AT`  | Production        | 위와 같은 값                         |
| `NEXT_PUBLIC_VERCEL_ENV`              | Vercel 시스템 값  | `production` (직접 넣지 않는다)      |
| `POSTHOG_PERSONAL_API_KEY`            | Production(서버)  | 사람 삭제 권한만 있는 개인 API 키    |
| `POSTHOG_PROJECT_ID`                  | Production(서버)  | Readiary 전용 프로젝트 ID            |

`NEXT_PUBLIC_VERCEL_ENV`는 Vercel이 Next.js 프로젝트에 붙이는 시스템 변수다. 프로젝트 설정의 **Automatically expose System Environment Variables**가 켜져 있어야 빌드에 들어간다. 2026-12-15 readiary 프로젝트에서 이 설정이 켜져 있음을 Vercel API로 확인했다. 시행 전에 프로덕션 빌드에서 값이 `production`인지 본다. 없으면 브라우저 분석은 켜지지 않는다(서버 이벤트만 나간다).

Preview·Development에는 넣지 않는다. 비밀값은 문서·로그·PR에 적지 않는다.

## 보내는 방식

- 브라우저(posthog-js)는 같은 오리진의 `/ingest`로 보내고, `app/ingest/[...path]/route.ts`가 PostHog EU(`eu.i.posthog.com`, 스크립트는 `eu-assets.i.posthog.com`)로 넘긴다. 넘기는 헤더는 `content-type`·`content-encoding`·`user-agent`·`accept`뿐이다. 로그인 쿠키·인증 헤더·IP 헤더(`x-forwarded-for` 등)는 넘기지 않고, PostHog의 `set-cookie`는 돌려주지 않는다. 이용 분석이 꺼져 있으면 404다.
- posthog-js가 `/ingest/e/`처럼 끝에 `/`를 붙이므로 `skipTrailingSlashRedirect`를 켜고, `/ingest/` 밖의 주소는 `TRAILING_SLASH_REDIRECT`(`lib/routes.ts`)로 전처럼 `/` 없는 주소로 보낸다.
- 브라우저는 init 직후 `$geoip_disable`을 등록해 위치를 찾지 않는다. 서버(posthog-node)도 `disableGeoip`이고, 재시도 없이 3초 안에 끝낸다.
- `/ingest`는 `proxy.ts` matcher 밖이고 PWA가 캐시하지 않는다.

## 추적 방지 신호

- 브라우저: Global Privacy Control 또는 Do Not Track(`navigator.doNotTrack === '1'`)이 있으면 posthog-js를 불러오지도 않는다.
- 서버: 저장 API 요청에 `sec-gpc: 1` 또는 `dnt: 1`이 있으면 그 요청을 보낸 독자의 이벤트를 보내지 않는다. 친구 수락처럼 상대에게도 생기는 이벤트(요청자의 `friend_added`)는 그 사람의 신호가 이 요청에 없으므로 적용하지 않고, 그 사람의 끄기 설정만 본다.
- 방문 통계도 같은 두 신호에서 보내지 않는다.

## PostHog 조직

Readiary는 **전용 조직**의 프로젝트만 쓴다. 기존 ArcHive 조직(arc의 Default project, 206317)에는 아무것도 만들거나 보내지 않는다. 무료 요금제는 조직당 프로젝트가 하나이고 무료 한도·청구가 조직 단위로 합쳐지기 때문이다. PostHog MCP 도구는 기본값으로 arc 프로젝트를 가리키므로 매번 프로젝트 ID를 확인한 뒤 호출한다.

프로젝트 설정: 서버 EU, 시간대 Asia/Seoul, IP 익명화 켬, autocapture·세션 녹화·히트맵·웹 바이탈·콘솔 로그 끔. 조직 설정의 **AI service providers**(PostHog AI)를 끈다 — 켜 두면 이벤트·사람 데이터가 외부 AI 사업자로 넘어가 처리방침에 없는 이전이 된다. 이벤트 보관 기간은 무료 요금제에서 1년으로 고정이다(2026-12-15 PostHog 문서 확인, 처리방침 제3조 제7항). 사람(분석 ID)과 그 속성은 기한 없이 남으므로 탈퇴 때 삭제를 요청한다.

## 수집하는 것

이벤트 15개와 속성 허용 목록은 설계 문서의 「이벤트 15개」 표와 `lib/analytics/events.ts`가 기준이다. 표에 없는 이벤트나 속성을 더하면 처리방침과 이 문서를 같은 변경에서 고친다.

- 브라우저가 보낸다: `landing_viewed`, `start_clicked`, `signup_started`, `book_finished`, `app_opened`(하루 한 번), `recall_card_opened`, `monthly_excerpt_opened`, `notification_opened`.
- 서버가 저장 성공 뒤 보낸다: `onboarding_completed`, `book_registered`, `entry_saved`, `records_exported`, `friend_added`, `like_added`, `comment_added`.
- 사람 속성(한 번만): 익명 첫 방문 때 `first_referrer_domain`, `first_screen`(화면 이름), `entry_via`(`invite`·`share`·`notification`·`direct`), `utm_source`·`utm_medium`·`utm_campaign`. 로그인 때 `signup_month`(KST `YYYY-MM`).
- 자동 속성은 기기·운영체제·브라우저 종류만 남긴다. 원문 UA, 화면·창 크기, 시간대, 브라우저 언어, IP, 화면 제목, UTM 세 개 밖의 캠페인 값과 광고 클릭 식별자, 검색어는 `before_send`에서 지운다(`$initial_*`·`$session_entry_*` 포함).
- 첫 화면 이벤트는 posthog-js가 준비되기 전에 생길 수 있어 10개까지 붙잡아 두었다가 opt-in 뒤 보낸다. 끈 독자의 이벤트는 버린다.

## 오류 기록

2026-12-29 공고한 처리방침 개정으로 **2027-01-28 0시(KST)부터** 브라우저에서 처리하지 못한 오류를 PostHog `$exception`으로 보낸다(공고 30일 — 기본으로 켜지는 수집이 늘어나는 불리한 변경으로 본다).

- 켜는 조건: 이용 분석이 켜져 있고(위의 조건, 끈 독자·추적 방지 신호 포함) 시각이 `ERROR_TRACKING_EFFECTIVE_AT`(`lib/analytics/config.ts`, 코드 상수)을 지났을 때. 환경변수로는 앞당길 수 없다.
- 무엇을: posthog-js `capture_exceptions`의 처리 안 된 오류(`window.onerror`)와 처리 안 된 Promise 거절만. `console.error`는 받지 않는다. posthog-js 1.460.0 기준.
- 시행 시각 전에 연 화면은 `capture_exceptions: false`로 초기화되어 새로 불러올 때까지 켜지지 않는다. `before_send`도 보낼 때마다 시각을 다시 확인해 그 전의 `$exception`을 버린다.
- 자동 오류는 `send()`를 거치지 않으므로 `before_send`가 지금 보내는 중인지(`capturing`)도 본다. 설정 확인 실패·끄기·reset으로 흐름이 멈추면 posthog 인스턴스가 opt-in 상태로 남아 있어도 `$exception`을 버린다.
- `before_send`(`scrubCapture`)가 남기는 것: 오류마다 종류(`type`), 메시지(`value` — 따옴표로 묶인 글(첫 따옴표부터 마지막 따옴표까지, 따옴표가 하나면 그 뒤 전부. 영어 축약형은 제외)·이메일·인터넷 주소를 지우고 300자까지), `mechanism`의 처리 여부·종류, 스택 프레임의 파일(빌드 스크립트 `/_next/static/…`만 그대로, 그 밖의 주소는 화면 이름)·함수·줄·칸·`in_app`, 그리고 `$exception_level`. `$exception_steps`와 그 밖의 `$exception_*`, 프레임의 `context_line`·`vars`는 버린다. 화면 주소·기기·IP 같은 공통 속성은 다른 이벤트와 같은 규칙을 거친다.
- 보관과 탈퇴: 다른 이벤트와 같다(무료 요금제 1년, 탈퇴 때 사람·이벤트 삭제 요청). PostHog 문서 「Events retention」은 오류 이벤트도 같은 보관 기간을 따른다고 적는다.
- 소스맵은 올리지 않는다. 스택은 빌드된 파일의 줄·칸으로만 보인다. 올리려면 처리방침과 무관하게 운영 판단으로 따로 정한다.
- 시행일이 바뀌면 `lib/legal/texts.ts`의 `ERROR_TRACKING_PRIVACY_EFFECTIVE`, `PRIVACY_NOTICE_REVISION.noticeUntil`, `lib/analytics/config.ts`의 `ERROR_TRACKING_EFFECTIVE_AT`을 함께 바꾼다(`privacy-2027-01-05.test.ts`가 맞는지 본다. 파일 이름은 개정판 시행일이다).

## 운영자 제외

운영자 본인 계정은 실사용 겸 테스트 계정이므로 실사용 지표에서 뺀다. PostHog에는 운영자 계정들의 분석 ID로 "내부 사용자" 코호트를 만들고 프로젝트의 테스트 계정 필터를 켠다. DB 기준 집계는 비공개 제외 목록(v1, 3개 계정)을 쓴다. 이메일·UUID·분석 ID 목록은 저장소·PR에 넣지 않는다.

## 끄는 방법

- 독자: 설정의 "이용 분석 보내지 않기". 계정에 저장되어 다른 기기에서도 지켜진다. 이미 열려 있던 다른 기기의 화면은 다시 볼 때 설정을 읽어 따른다(5분에 한 번까지). 로그인한 독자는 이 설정을 먼저 확인하고, 끈 독자에게는 posthog-js를 불러오지 않는다.
- 끄기는 계정 설정이다. 끈 독자가 로그아웃한 뒤 같은 브라우저에서 둘러보면 익명 방문으로 셀 수 있다(그 브라우저의 분석 ID는 로그아웃 때 새로 만든다). 브라우저 단위로 막으려면 추적 방지 신호를 켠다.
- 운영 전체: `NEXT_PUBLIC_POSTHOG_KEY`를 지우고 재배포하면 이용 분석이 멈춘다. 방문 통계는 Vercel 대시보드의 Analytics에서 끈다.

## 탈퇴

14일 유예 뒤 계정을 지우는 cron이 지우기 전에 분석 ID를 삭제 대기열(`analytics_deletion_queue`)에 옮기고, PostHog에 사람과 이벤트 삭제를 요청한다. 방문 통계는 개인을 알아볼 수 없는 집계값이라 지울 대상이 없다.

- PostHog가 받아들이면(2xx이고 `deletion_errors`가 없으면) 행을 지운다. 지울 사람이 없던 ID(식별된 적 없음)도 끝난 것으로 본다.
- 아니면 행을 남기고 `attempts`를 올리고 `last_error_code`에 남긴다: HTTP 상태(`500` 등), `partial`(202인데 삭제 오류), `bad_response`(본문이 JSON이 아님), `timeout`, `network`. 다음 실행이 적게 시도한 행부터 다시 요청한다.
- `401`·`403`은 키 문제라 그 행에만 남기고 그 실행을 멈춘다. 키를 고친다.
- 한 실행은 50행까지, 60초 중 50초까지만 쓴다.
- 확인: cron 응답의 `analytics_failed`가 0보다 크면 대기열을 본다(`select attempts, last_error_code, requested_at from analytics_deletion_queue order by attempts desc`). 10번 이상 실패한 행은 로그에 `analytics_deletion_stuck`(시도 횟수만, ID 없음)으로 남는다.

## 법적 근거 메모

2026-12-15 국가법령정보센터에서 현행 원문(법 2026.9.11 시행, 시행령 2026.11.10 시행)을 확인했다. 운영자의 판단 기록이며 법률 자문이 아니다.

- **처리방침 기재**: 법 제30조 제1항 제7호(자동 수집 장치의 설치·운영과 거부) → 방침 제7조. 시행령 제31조 제1항 제2호(국외 이전의 근거와 법 제28조의8 제2항 각 호: 항목, 국가·시기·방법, 이전받는 자의 명칭과 연락처, 목적·보유 기간, 거부 방법·절차·효과) → 방침 제5조.
- **변경 공고 기간**: 법에는 없다(법 제30조 제2항, 시행령 제31조 제2항은 홈페이지 지속 게재만 요구). 7일·30일은 방침 제11조의 자체 기준이다.
- **수집 근거**: 서비스 제공 처리는 법 제15조 제1항 제4호(계약), 방문 통계·이용 분석은 같은 항 제6호(정당한 이익). 최소 항목, 본문 제외, 언제든 끄기로 이용자 권리를 보장한다.
- **국외 이전 근거**: 법 제28조의8 제1항 제3호(계약 이행을 위한 처리위탁·보관 + 처리방침 공개). PostHog EU 저장소(독일)는 개인정보위의 EU 동등성 인정(공고 제2025-68호, 같은 항 제5호) 지역이지만, PostHog 직원의 EU 밖 접근이 있어 미국 조회 가능성을 함께 적었다.
- **남은 위험**: "분석이 계약 이행에 필요한 위탁인가"에 반론이 있고 개인정보위의 공식 해석은 찾지 못했다. 2026-12-15 운영자가 기본 켬 + 끄기(A안)를 택했다. 필요하면 개인정보위 온라인 질의로 해석을 받는다. 동의 방식(별도 동의, 같은 항 제1호)으로 바꾸면 이 위험은 사라지지만 수집량이 크게 준다.
- **사업자 명칭**: 처리방침의 위탁 사업자는 각 사 약관·DPA의 계약 상대방으로 적는다(2026-12-15 확인). Supabase는 약관 1(j)항에 따라 Supabase Pte. Ltd.(싱가포르)다(AWS Marketplace 구매일 때만 Supabase, Inc.). Resend는 서비스명이고 계약 상대방·처리자는 Plus Five Five, Inc.(미국, DPA 연락처 privacy@resend.com)다. 이전 판은 Supabase, Inc., Resend, Inc.로 잘못 적었다.

## 검증

- 시행 전: 프로덕션에서 `/_vercel/insights`(방문 통계)와 `/ingest`(이용 분석) 요청이 없는지 브라우저 네트워크로 본다.
- 방문 통계 시행 뒤: Vercel 대시보드 또는 MCP `count_pageviews`로 수신을 확인하고, 기록 상세 같은 화면의 주소가 `[id]`로 바뀌어 있는지 본다.
- 이용 분석 시행 뒤: 운영자 계정으로 15개 이벤트를 한 번씩 일으켜 수신·속성을 확인하고, 끄기를 켠 뒤 이벤트가 0건인지 본다.
