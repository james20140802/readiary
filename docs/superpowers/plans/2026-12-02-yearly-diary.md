# 해마다 일기장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 독자가 프로필 일기장 장에서 해를 골라, 그 해에 다 읽은 책을 완독한 날 순서의 연표로 읽는다. 진행 중인 올해도 볼 수 있다.

**Architecture:** 새로 저장하는 것은 없다. SECURITY DEFINER RPC 둘(해 목록, 한 해의 연표)이 본인 것만 읽을 때 계산해 돌려준다. 연표 RPC는 내부 함수 `book_sentence_resolve`(#186)와 `book_closings`(#187)를 쓴다. 서버 컴포넌트 `/profile/diary/[year]`가 RPC 둘을 불러 표시용 컴포넌트에 넘긴다. 클라이언트 상태와 API route는 없다.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind, Supabase(PostgreSQL RPC), Vitest + Testing Library(`.test.ts`에서 `createElement`), PGlite DB 계약 테스트(`npm run test:db`).

**Spec:** `docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md` — 4절(해마다 일기장), 5.3·5.4(데이터), 7절(문서), 8절(확인), 9절(맡긴 것).

## Global Constraints

- 본인만 본다. RPC는 `auth.uid()`의 것만 돌려주고 다른 사람을 가리키는 인자가 없다. 친구 공개, 외부 공유, 이미지 내보내기는 만들지 않는다.
- 연표의 한 줄은 완독한 책 한 권이다. 완독한 책은 `finished_at`의 **KST 날짜의 해**에 놓인다(`(finished_at at time zone 'Asia/Seoul')::date`). `entries.date`는 이미 날짜(date)라 그대로 쓴다.
- `is_finished`이지만 `finished_at`이 빈 옛 책은 그 책의 **마지막 기록 날짜의 해**에 놓고 날짜 자리에 달만 적는다. 기록도 없으면 싣지 않는다.
- 완독을 취소한 책(`is_finished`가 true가 아님)은 `finished_at`이 남아 있어도 완독 줄에 없다.
- 본인 화면이므로 나만 보기 기록의 문장과 나만 보기 책 후기도 그대로 보인다.
- 맨 위 숫자는 한 줄뿐: `2026 · 책 7권, 문장 132개`. 그래프, 목표, 지난해와의 비교, 순위는 없다. 올해도 숫자를 그대로 둔다(사용자 결정 2026-12-02).
- 진행 중인 올해도 해 목록에 있고 연표를 볼 수 있다(사용자 결정 2026-12-02). 오늘 화면의 안내, 연말 알림, 푸시, 새 설정은 만들지 않는다.
- 문장이 없는 책은 제목만, 책 후기가 없는 책은 문장까지만. 빈 자리나 "아직 없어요" 문구를 두지 않는다.
- 화면 문구에서 덮으며는 `책 후기`라고 부른다(사용자 결정 2026-12-02, 설계 4.1 그림의 `덮으며 —`를 대신한다).
- 마이그레이션은 새 함수만 더한다. SECURITY DEFINER 함수는 `set search_path = ''`, `revoke all … from public, anon`, `grant execute … to authenticated`.
- 디자인 문법(AGENTS.md): 책 상세의 원고 흐름과 같은 문법(여백에 날짜, 본문에 책, 헤어라인). 카드·그림자 금지, 토큰 색만, `dark:` 분기 금지, 문장·책 제목은 `font-serif`, 날짜·라벨·숫자는 `font-sans`, 걷어 낸 일기장 권 그림을 되살리지 않는다.
- 문구는 이 계획에 적힌 그대로 쓴다. 환경 파일·비밀값을 만들거나 복사하지 않는다. `git stash` 금지.
- 커밋 메시지 끝에 `Co-Authored-By: Claude <noreply@anthropic.com>`.

**계획자 판단(설계가 비워 둔 것)** — 검토에서 바꿀 수 있다.

1. 경로는 `/profile/diary/[year]`. 해는 네 자리 숫자 1900~2100만 받고 그 밖은 404다.
2. 달이 바뀔 때 달 라벨을 따로 두지 않는다. 여백의 날짜(`4월 2일`)가 이미 달을 말한다.
3. 책 후기는 앞 300자만 실어 보내고 화면에서 세 줄로 자른다. "더 보기"는 없고, 줄 전체가 책 상세로 가는 링크다.
4. 이 책의 문장은 자르지 않고 보내고 화면에서 네 줄로 자른다.
5. 읽고 있는 책 줄에서 그 해에 남긴 문장이 0개면 숫자를 적지 않고 제목만 적는다.
6. 예전 해에 완독하고 이 해에 기록을 더 남긴 책은 설계 4.2의 정의대로 이 해의 `읽고 있는 책`에 든다.
7. 이전·다음 해는 해 목록(기록이나 완독이 있는 해)에서 이웃한 해다. 빈 해를 건너뛴다.
8. 프로필의 해 목록은 `일기장` 장에서 `달마다 한 문장` 아래, `언제 읽었나` 위에 둔다. 해 목록을 읽지 못하면 그 줄만 그리지 않는다.
9. 오류 화면은 기존 `app/(app)/error.tsx`(다시 시도)를 그대로 쓴다. 새 error.tsx를 만들지 않는다.

## Review Focus

1. **12월 31일과 1월 1일의 KST 경계** — `finished_at`이 UTC로 12월 31일 15:00 이후면 KST로는 이듬해 1월 1일이다. 그 책은 이듬해 연표에 `1월 1일`로 놓여야 한다. (Task 1 계약)
2. **남의 것이 섞인다** — 다른 사람(친구 포함)의 책·기록·책 후기는 해 목록에도 연표에도 숫자에도 들지 않는다. (Task 1 계약)
3. **완독을 취소한 책과 `finished_at`이 빈 옛 책** — 취소한 책은 완독 줄에서 빠져 읽고 있는 책으로 가고, 옛 책은 마지막 기록의 해에 달만 적혀 놓인다. 기록도 없으면 어디에도 없다. (Task 1 계약)
4. **주소로 직접 들어온 이상한 해** — `/profile/diary/abc`, `/profile/diary/20260`, 기록이 없는 `/profile/diary/1999`. 앞의 둘은 404, 마지막은 빈 해 안내. (Task 2 테스트, Task 3 테스트)
5. **재료가 빠진 줄** — 문장도 책 후기도 없는 완독 책, 완독 없이 읽던 책만 있는 해. 빈 자리나 깨진 구분선 없이 그려져야 한다. (Task 3 테스트)

---

### Task 1: DB — 해 목록과 연표 RPC

**Files:**
- Create: `supabase/migrations/20261202090000_yearly_diary.sql`
- Create: `supabase/tests/yearly_diary_contract.sql`, `supabase/tests/run-yearly-diary-contract.mjs`
- Modify: `supabase/tests/fixtures/prod-public-schema.json`(`functions`에 두 줄, `_captured` 끝에 "Plus the yearly diary migration (20261202090000) as expected values: not applied to production yet."), `types/supabase.d.ts`(수작업 관리 파일, `Functions`에 두 줄)
- 참고: `supabase/migrations/20261129090000_book_sentences.sql`(`book_sentence_resolve`), `supabase/migrations/20261201090000_book_closings.sql`, `supabase/tests/book_closings_contract.sql`(테스트 도구 `t.as_user`·`t.eq`·`t.id`와 자료 넣는 방식), `supabase/tests/run-book-closings-contract.mjs`

**Interfaces — Produces:**

```sql
get_diary_years() returns jsonb            -- stable, security definer. 예: [2026, 2025]
get_diary_year(p_year integer) returns jsonb  -- stable, security definer
```

둘 다 `auth.uid()`가 null이면 `raise exception 'Authentication required'`.

`get_diary_years`: 내 책의 `entries.date`의 해, 그리고 `is_finished is true`이고 `finished_at`이 있는 내 책의 KST 완독 해를 합쳐 중복 없이 **큰 해부터** 담은 정수 배열. 하나도 없으면 `[]`.

`get_diary_year(p_year)` 응답:

```json
{
  "year": 2026,
  "bookCount": 2,
  "sentenceCount": 5,
  "finished": [
    {
      "userBookId": "…", "bookId": "…", "title": "소년이 온다", "author": "한강",
      "finishedOn": "2026-04-02",
      "month": 4,
      "sentence": "당신이 죽은 뒤…",
      "closing": "읽는 내내…",
      "closingMore": false
    }
  ],
  "reading": [
    { "userBookId": "…", "bookId": "…", "title": "토지 1", "sentenceCount": 9 }
  ]
}
```

- `finished`: `is_finished is true`인 내 책 중 놓이는 날(`finished_at`의 KST 날짜, 비었으면 그 책의 마지막 `entries.date`)의 해가 `p_year`인 책. 놓이는 날이 null이면 제외. 순서는 놓이는 날 오름차순, 같으면 `user_books.created_at`, `id`.
- `finishedOn`: `finished_at`이 있으면 KST 날짜(`YYYY-MM-DD`), 없으면 null. `month`: 놓이는 날의 달(1~12), 항상 있다.
- `sentence`: `book_sentence_resolve(v_user, <finished의 user_book_id 배열>, false)`가 정한 기록의 `quote`. 없으면 null. `author`는 `books.author` 그대로(null 가능).
- `closing`: `book_closings.body`의 `left(btrim(body), 300)`(나만 보기 포함), 없으면 null. `closingMore`: `char_length(btrim(body)) > 300`, 글이 없으면 false.
- `reading`: `p_year`에 `entries.date`가 있는 내 책 중 `finished`에 들지 않은 책. `sentenceCount`는 그 책의 그 해 기록 중 `quote ~ '[^[:space:]]'`인 수. 순서는 그 해의 마지막 `entries.date` 오름차순, 같으면 `id`.
- `bookCount`: `finished`의 길이. `sentenceCount`: 내 모든 책의 그 해 기록 중 `quote ~ '[^[:space:]]'`인 수.
- 아무것도 없는 해도 같은 모양으로 `bookCount` 0, 빈 배열 둘을 돌려준다.

- [ ] **Step 1: 계약 테스트를 쓴다** — `supabase/tests/yearly_diary_contract.sql`, `run-yearly-diary-contract.mjs`(덮으며 것을 파일 이름만 바꿔 따른다).

자료: A(…001) 주인, C(…003) A의 수락된 친구, D(…004) 남. A의 책과 검사:

| 책 | 상태 | 기대 |
| --- | --- | --- |
| B1 | 완독, `finished_at = '2026-04-02 03:00+00'`, 2026년 문장 기록 2개(하나는 `is_private`), 책 후기 있음(`is_private = true`, 짧은 글) | 2026 `finished` 첫 줄. `finishedOn` `2026-04-02`, `month` 4, `sentence`와 `closing`이 null이 아님, `closingMore` false |
| B2 | 완독, `finished_at = '2026-12-31 15:30+00'`, 기록 없음 | 2026 `finished`에 **없고** 2027 `finished`에 `finishedOn` `2027-01-01`, `month` 1, `sentence`·`closing` null |
| B3 | 완독, `finished_at` null, 기록 날짜 `2025-11-03`, `2026-02-10`(문장 있음) | 2026 `finished`에 `finishedOn` null, `month` 2. 2025 `reading`에 있음 |
| B4 | 완독, `finished_at` null, 기록 없음 | 어느 해에도 없음 |
| B5 | 읽는 중, 2026년 기록 3개(문장 2개, 생각만 1개) | 2026 `reading`에 `sentenceCount` 2 |
| B6 | `is_finished = false`, `finished_at = '2026-06-01 00:00+00'`(취소한 책), 2026년 문장 기록 1개 | 2026 `finished`에 없고 `reading`에 있음 |
| B7 | 완독, `finished_at = '2026-08-01 00:00+00'`, 책 후기 400자 | `closing` 길이 300, `closingMore` true |

검사할 것(각각 `t.eq` 또는 `raise exception`):

- A의 `get_diary_years()` = `[2027, 2026, 2025]`.
- A의 2026: `finished`의 `userBookId` 순서 = B3(2월), B1(4월), B7(8월). `bookCount` 3. `sentenceCount` = A의 2026년 문장 기록 수(B1 2 + B3 1 + B5 2 + B6 1 = 6). `reading`의 순서와 `sentenceCount`.
- A의 2024(아무것도 없는 해) = `{"year":2024,"bookCount":0,"sentenceCount":0,"finished":[],"reading":[]}`.
- C와 D에게도 책·기록·완독·책 후기를 2026년에 넣은 뒤에도 A의 2026 응답이 그 전과 `t.same`. C의 `get_diary_years()`에는 C의 해만 있고, D의 `get_diary_year(2026)`에 A의 책이 없다.
- 로그인하지 않은 호출(claims 없음)은 두 함수 모두 `Authentication required`.
- `anon`에게 실행 권한이 없다(`has_function_privilege('anon', 'public.get_diary_year(integer)', 'execute')`가 false, `get_diary_years()`도).

- [ ] **Step 2: 실패를 확인한다**

Run: `node supabase/tests/run-yearly-diary-contract.mjs`
Expected: 실패 — `function public.get_diary_years() does not exist`

- [ ] **Step 3: 마이그레이션을 쓴다** — 위 Interfaces대로 함수 둘. `begin; … commit;`, 파일 머리에 한글 주석(무엇을, 본인만, 새 함수만 더해 먼저 적용해도 안전함). `language plpgsql stable security definer set search_path = ''`, 모든 객체는 `public.` 접두사.

- [ ] **Step 4: 통과를 확인한다**

Run: `node supabase/tests/run-yearly-diary-contract.mjs` → `통과: yearly_diary_contract.sql`

- [ ] **Step 5: fixture와 타입을 고친다**

`prod-public-schema.json`의 `functions`에 `["get_diary_years", ""]`, `["get_diary_year", "p_year integer"]`(인자 없는 함수의 표기는 같은 파일의 다른 무인자 함수를 따른다). `types/supabase.d.ts`:

```ts
get_diary_years: { Args: Record<PropertyKey, never>; Returns: Json };
get_diary_year: { Args: { p_year: number }; Returns: Json };
```

- [ ] **Step 6: 전체 DB 계약과 타입을 확인한다**

Run: `npm run test:db` → 모두 통과(파일 하나 늘어남). `npx tsc --noEmit` → 오류 없음.

- [ ] **Step 7: Commit** — `feat: 해마다 일기장의 해 목록과 연표 RPC를 더한다`

---

### Task 2: `lib/yearly-diary` — 타입, 계산, 서버 읽기

**Files:**
- Create: `lib/yearly-diary/types.ts`, `lib/yearly-diary/model.ts`, `lib/yearly-diary/server.ts`
- Test: `lib/yearly-diary/__tests__/model.test.ts`
- 참고: `lib/book-closing/server.ts`(RPC 부르는 모양), `lib/monthly-excerpt/server.ts`(실패를 던지는 읽기), `lib/dates.ts`(`todayKST`)

**Interfaces — Consumes:** Task 1의 RPC 둘.

**Interfaces — Produces:**

```ts
// types.ts
export interface DiaryFinishedRow {
  userBookId: string; bookId: string; title: string; author: string | null;
  finishedOn: string | null; month: number;
  sentence: string | null; closing: string | null; closingMore: boolean;
}
export interface DiaryReadingRow { userBookId: string; bookId: string; title: string; sentenceCount: number }
export interface DiaryYear {
  year: number; bookCount: number; sentenceCount: number;
  finished: DiaryFinishedRow[]; reading: DiaryReadingRow[];
}

// model.ts
export function parseDiaryYear(param: string): number | null;   // '2026' → 2026. 네 자리 숫자이고 1900~2100일 때만
export function diaryHref(year: number): string;                 // '/profile/diary/2026'
export function diaryNeighbors(years: number[], year: number): { prev: number | null; next: number | null };
export function finishedLabel(row: Pick<DiaryFinishedRow, 'finishedOn' | 'month'>): string; // '4월 2일' | '2월'
export function diarySummary(d: Pick<DiaryYear, 'bookCount' | 'sentenceCount'>): string;     // '책 7권, 문장 132개'
export function readingHeading(year: number, today: string): string; // today는 'YYYY-MM-DD'(KST)
export function isEmptyDiary(d: DiaryYear): boolean;             // finished와 reading이 모두 비었을 때

// server.ts — 실패하면 던진다(오류 화면이 받는다)
export async function fetchDiaryYears(): Promise<number[]>;
export async function fetchDiaryYear(year: number): Promise<DiaryYear>;
```

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `model.test.ts`

```ts
expect(parseDiaryYear('2026')).toBe(2026);
for (const bad of ['abc', '20260', '026', '1899', '2101', '2026.0', ' 2026', '-2026', ''])
  expect(parseDiaryYear(bad)).toBeNull();
expect(diaryHref(2026)).toBe('/profile/diary/2026');
// years는 큰 해부터. prev는 더 이른 해, next는 더 늦은 해
expect(diaryNeighbors([2027, 2026, 2024], 2026)).toEqual({ prev: 2024, next: 2027 });
expect(diaryNeighbors([2026], 2026)).toEqual({ prev: null, next: null });
// 목록에 없는 해(빈 해로 직접 들어옴)는 가장 가까운 이웃을 준다
expect(diaryNeighbors([2027, 2024], 2025)).toEqual({ prev: 2024, next: 2027 });
expect(finishedLabel({ finishedOn: '2026-04-02', month: 4 })).toBe('4월 2일');
expect(finishedLabel({ finishedOn: null, month: 2 })).toBe('2월');
expect(diarySummary({ bookCount: 7, sentenceCount: 132 })).toBe('책 7권, 문장 132개');
expect(diarySummary({ bookCount: 0, sentenceCount: 3 })).toBe('문장 3개'); // 0인 쪽은 적지 않는다(실화면 확인 뒤 고침)
expect(readingHeading(2026, '2026-12-02')).toBe('읽고 있는 책');
expect(readingHeading(2025, '2026-12-02')).toBe('이 해에 읽던 책');
expect(isEmptyDiary({ year: 1999, bookCount: 0, sentenceCount: 0, finished: [], reading: [] })).toBe(true);
```

- [ ] **Step 2: 실패 확인** — `npx vitest run lib/yearly-diary` → 모듈 없음으로 실패
- [ ] **Step 3: `types.ts`, `model.ts`, `server.ts`를 쓴다.** `server.ts`는 `createSupabaseServerClient`로 RPC를 부르고, `error`면 `console.error('Yearly diary unavailable:', error.code)` 뒤 `throw new Error('yearly_diary_unavailable')`. `fetchDiaryYears`는 숫자가 아닌 값을 걸러 낸다.
- [ ] **Step 4: 통과 확인** — `npx vitest run lib/yearly-diary` → PASS
- [ ] **Step 5: Commit** — `feat: 해마다 일기장의 타입과 표시 계산, 서버 읽기를 더한다`

---

### Task 3: 연표 화면 `/profile/diary/[year]`

**Files:**
- Create: `components/yearly-diary/YearDiary.tsx`, `components/yearly-diary/YearDiarySkeleton.tsx`
- Create: `app/(app)/profile/diary/[year]/page.tsx`, `app/(app)/profile/diary/[year]/loading.tsx`
- Modify: `lib/shell/routes.ts`, `lib/shell/__tests__/routes.test.ts`
- Test: `components/yearly-diary/__tests__/YearDiary.test.ts`
- 참고: `components/books/BookDetailContent.tsx`의 `manuscript()`(여백 날짜 + 본문의 원고 문법, 헤어라인), `components/book-closing/BookClosingNote.tsx`(라벨 한 줄 + 접힌 본문), `components/monthly-excerpt/ArchiveSkeleton.tsx`(스켈레톤 문법), `app/(app)/books/[book_id]/excerpts/page.tsx`(서버 페이지 모양)

**Interfaces — Consumes:** Task 2의 모든 export.

**Interfaces — Produces:**

```ts
// 표시만 하는 컴포넌트(훅·상태 없음, 서버 컴포넌트로 둘 수 있다)
export default function YearDiary(props: { diary: DiaryYear; years: number[]; today: string }): JSX.Element;
export default function YearDiarySkeleton(): JSX.Element;
```

**화면 틀:** `/profile`은 `LEAVES_ROUTES`에 접두사로 걸려 있어 이 경로가 `leaves`로 판정된다. `frameFor`에서 `LEAVES_ROUTES` 검사보다 **앞에** `/^\/profile\/diary\/[^/]+$/`이면 `'plain'`을 돌려주고, 같은 정규식을 `MARGIN_PLAIN`에 더한다(주석에 "해마다 일기장" 한 줄). `tabFor`는 지금처럼 `me`여야 한다.

**`YearDiary`의 모양과 문구:**

```
‹ 프로필                         (Link href="/profile", 글 링크)

2026                             (h1, text-page-title font-serif)
책 7권, 문장 132개               (diarySummary, font-sans 보조색)

 4월 2일   『소년이 온다』        (여백: finishedLabel, 본문: 책 제목 font-serif)
           한강                  (author가 있을 때만, 보조색)
           “당신이 죽은 뒤…”      (sentence가 있을 때만, font-serif, 네 줄에서 자름)
           책 후기 — 읽는 내내…   (closing이 있을 때만, 세 줄에서 자름)
 ─────                           (줄 사이 헤어라인)
 2월       『…』

 ──
 읽고 있는 책                     (readingHeading. reading이 있을 때만 구역 전체를 그린다)
           『토지 1』 · 문장 9개   (sentenceCount가 0이면 제목만)

‹ 2025                 2027 ›    (diaryNeighbors. 없는 쪽은 그리지 않는다)
```

- 완독 줄 하나와 읽고 있는 책 줄 하나는 각각 통째로 `Link href={`/books/${bookId}`}`다. 목록은 `<ol>`(완독), `<ul>`(읽고 있는 책).
- 이전·다음 해는 `<nav aria-label="다른 해">` 안의 `Link`이고 접근 이름은 `2025년`, `2027년`이다.
- `closing`의 끝에 `closingMore`가 true면 `…`을 붙인다(줄임이 CSS로만 보이지 않게).
- 책 제목은 낫표(`『』`)로 감싼다. 문장은 큰따옴표 `“ ”`로 감싼다.
- 빈 해(`isEmptyDiary`): h1 해 아래에 `이 해에는 남긴 기록이 없어요`와 `Link href="/profile"` `프로필로 돌아가기`만 그린다. 숫자 줄과 목록은 없다. 이웃 해 nav는 그린다.
- 줄 자르기는 `line-clamp-N`만 쓰고 같은 요소에 `block`을 같이 쓰지 않는다(알려진 버그).

**`page.tsx`:** `params`는 Promise다. `parseDiaryYear`가 null이면 `notFound()`. `Promise.all([fetchDiaryYear(year), fetchDiaryYears()])` 뒤 `<YearDiary diary years today={todayKST()} />`. `generateMetadata`로 제목 `${year}년 일기장`(같은 폴더 층의 다른 페이지가 metadata를 쓰는 방식을 따르고, 쓰지 않으면 생략). `loading.tsx`는 `YearDiarySkeleton`을 돌려준다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`routes.test.ts`에 더한다:

```ts
expect(frameFor('/profile/diary/2026')).toBe('plain');
expect(ruledFor('plain', '/profile/diary/2026')).toBe('margin');
expect(tabFor('/profile/diary/2026')).toBe('me');
expect(frameFor('/profile')).toBe('leaves');
expect(frameFor('/profile/edit')).toBe('leaves'); // 지금 값 그대로여야 한다
```

`YearDiary.test.ts`(`next/link`는 다른 컴포넌트 테스트의 방식대로 다룬다). 자료: 완독 둘(첫째는 `finishedOn: '2026-04-02'`, author·sentence·closing 있음, `closingMore: true` / 둘째는 `finishedOn: null, month: 6`, author·sentence·closing 모두 null), 읽고 있는 책 둘(`sentenceCount` 9와 0), `years: [2027, 2026, 2025]`, `today: '2026-12-02'`.

- h1 `2026`, 글 `책 2권, 문장 132개`가 있다.
- `4월 2일`, `6월`이 있다. 첫 줄의 링크 `href`가 `/books/<bookId>`다.
- 첫 줄에 문장과 `책 후기 — `로 시작하고 `…`로 끝나는 글이 있다. 둘째 줄의 `li` 안에는 `책 후기`도 따옴표(`“`)도 없다.
- `읽고 있는 책` 제목이 있고, `문장 9개`가 있고, `문장 0개`는 없다.
- `today: '2027-01-05'`로 그리면 제목이 `이 해에 읽던 책`이다.
- `reading: []`이면 `읽고 있는 책`도 `이 해에 읽던 책`도 없다. `finished: []`이고 reading만 있으면 `<ol>`이 없고 reading 구역은 있다.
- `2025년`, `2027년` 링크의 `href`가 `/profile/diary/2025`, `/profile/diary/2027`이다. `years: [2026]`이면 `다른 해` nav 안에 링크가 없다(또는 nav가 없다).
- 빈 해: `이 해에는 남긴 기록이 없어요`와 `프로필로 돌아가기`(href `/profile`)가 있고 `책 0권`은 없다.

- [ ] **Step 2: 실패 확인** — `npx vitest run components/yearly-diary lib/shell`
- [ ] **Step 3: `routes.ts`를 고치고, 컴포넌트 둘과 페이지·로딩을 쓴다.**
- [ ] **Step 4: 통과 확인** — `npx vitest run components/yearly-diary lib/shell` → PASS, `npx tsc --noEmit`, `npm run lint` → 오류 없음
- [ ] **Step 5: Commit** — `feat: 한 해의 연표 화면을 더한다`

---

### Task 4: 프로필 일기장 장의 해 목록

**Files:**
- Create: `components/yearly-diary/DiaryYearList.tsx`
- Modify: `components/profile/MeView.tsx`(`MeViewProps`에 `diaryYears`, 모바일 `Leaf title="일기장"`과 데스크톱 `DesktopLeaf id="me-diary"` 두 곳), `app/(app)/profile/(me)/page.tsx`
- Test: `components/yearly-diary/__tests__/DiaryYearList.test.ts`

**Interfaces — Consumes:** `fetchDiaryYears`, `diaryHref`(Task 2).

**Interfaces — Produces:**

```ts
// years가 null(읽지 못함)이거나 비었으면 null을 돌려준다(아무것도 그리지 않는다)
export default function DiaryYearList(props: { years: number[] | null; headingClassName: string; captionClassName: string }): JSX.Element | null;
// MeViewProps
diaryYears?: number[] | null;
```

**모양과 문구:**

```
해마다 일기장                    (h2, 그 장의 다른 h2와 같은 클래스 — 모바일 H2에 mt-[34px], 데스크톱 H2_DESK)
한 해에 다 읽은 책을 차례로       (캡션, CAP)
2026 · 2025 · 2024               (해마다 Link, 접근 이름 `2026년`, 사이의 가운뎃점은 aria-hidden)
```

- 해 링크는 `MeView.tsx`의 `TEXT_LINK` 문법을 따르고 눌리는 높이가 44px 이상이다(`min-h-11 inline-flex items-center`). 해가 많으면 줄바꿈한다(`flex flex-wrap`).
- 자리: `MySentences` 바로 아래, `언제 읽었나` 위. 데스크톱은 `max-w-[760px]` 상자 안, `MySentences` 아래.
- `page.tsx`: `Promise.all`에 `fetchDiaryYears().catch(() => null)`을 더해 `diaryYears`로 넘긴다. 연표 자체는 미리 가져오지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `years: [2026, 2025]`면 h2 `해마다 일기장`, 링크 `2026년`(href `/profile/diary/2026`)과 `2025년`이 이 순서로 있다. `years: []`와 `years: null`이면 컨테이너가 비어 있다.
- [ ] **Step 2: 실패 확인** — `npx vitest run components/yearly-diary`
- [ ] **Step 3: `DiaryYearList`를 쓰고 `MeView` 두 곳과 `page.tsx`에 잇는다.**
- [ ] **Step 4: 통과 확인** — `npm test` → 전부 PASS, `npx tsc --noEmit`, `npm run lint`
- [ ] **Step 5: Commit** — `feat: 프로필 일기장 장에 해 목록을 둔다`

---

### Task 5: 문서

**Files:**
- Modify: `AGENTS.md` — 제품 철학의 회고 목록에 `한 해의 연표`를, 주요 공간 표의 프로필 줄에 해마다 일기장을, "코드 탐색과 실행"에 한 줄을 더한다: `해마다 일기장(한 해에 다 읽은 책의 연표)은 components/yearly-diary/, lib/yearly-diary/, app/(app)/profile/diary/[year]/다. 저장하지 않고 읽을 때 계산하며 본인만 본다.`
- Modify: `docs/operations/privacy-release.md` — `해마다 일기장` 절: 본인 전용 RPC 둘, 다른 사람을 가리키는 인자가 없음, 나만 보기 문장·책 후기가 본인 화면에 그대로 보임, 계약 테스트가 확인한 것, 마이그레이션 `20261202090000`은 **아직 프로덕션에 적용하지 않음**, 실화면·실기기 미검증.
- Modify: `docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md` — 4절 끝에 `계획자 판단과 사용자 결정(2026-12-02)` 목록(이 계획의 판단 9개와 사용자 결정 둘: 올해도 볼 수 있다, 올해 숫자도 그대로)을 더하고, 4.1 그림의 `덮으며 —`를 `책 후기 —`로 고친다.

- [ ] **Step 1: 세 파일을 고친다.** 경로와 함수 이름은 실제 코드와 대조한다.
- [ ] **Step 2: 확인** — `npx prettier --check AGENTS.md docs/operations/privacy-release.md docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md`, 그리고 `npm test && npm run lint && npm run test:db` 전부 통과
- [ ] **Step 3: Commit** — `docs: 해마다 일기장의 위치와 공개 범위, 판단을 적는다`
