# 덮으며 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 완독한 독자가 책 한 권에 대해 글 한 편("덮으며")을 남기고, 책 상세 원고 끝과 책별 발췌집에서 다시 읽는다. 친구는 공개 글만 본다.

**Architecture:** 이 책의 문장(#186)과 같은 구조다. 전용 테이블 `book_closings`는 본인 읽기만 열고, 쓰기와 친구의 읽기는 SECURITY DEFINER RPC로만 한다. 서버 컴포넌트가 RPC로 읽어 `BookDetailContent`와 `ExcerptReader`에 prop으로 넘기고, 쓰기는 `/api/book-closings`를 거친다.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind, Supabase(PostgreSQL RLS + RPC), Vitest + Testing Library(`.test.ts`에서 `createElement`), PGlite DB 계약 테스트(`npm run test:db`).

**Spec:** `docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md` — 3절(덮으며), 5.2·5.4(데이터), 7절(문서), 8절(확인). 4절(해마다 일기장)은 이 계획의 범위가 아니다.

## Global Constraints

- 책마다 한 편. 본문은 `char_length(btrim(body)) between 1 and 10000`. 별점·평가 항목 없음.
- 완독한 책(`user_books.is_finished is true`)에만 쓰고 고치고 지운다. 완독을 취소해도 글은 지우지 않는다.
- 기본은 친구에게 보임(`is_private` 기본 false). 나만 보기인 글은 친구 응답에서 **글도, 자리도, 있다는 표시도 없다** — "나만 보기 글이 있는 책"과 "글이 없는 책"의 친구 응답은 글자 하나까지 같아야 한다.
- 좋아요·댓글·피드 소식·알림·외부 링크 공유·기록 꺼내기 수록은 만들지 않는다. 새 설정, 새 안내 띠도 없다.
- 덮으며가 없는 책에 빈 자리나 "아직 쓰지 않았어요" 같은 문구를 두지 않는다. 쓰는 길은 완독 직후 권유 한 번과 책 메뉴뿐이다.
- 권유는 완독 선언마다 한 번. 이미 글이 있는 책을 다시 완독하면 권유를 건너뛰고 지금처럼 토스트(`다 읽은 책으로 꽂았어요.`)를 띄운다.
- 마이그레이션은 새 객체만 더한다. SECURITY DEFINER 함수는 `set search_path = ''`, `revoke all … from public, anon`, 쓰기 RPC는 맨 앞에서 `perform public.assert_account_active();`.
- 디자인 문법(AGENTS.md): 토큰 색만, `dark:` 분기 금지, 그림자 금지(간지 재질 제외), 문장·본문은 `font-serif`, 라벨·버튼은 `font-sans`, lucide 아이콘 `strokeWidth={1.75}`, 긴 글 입력은 `Textarea variant="line"`.
- 문구는 이 계획에 적힌 그대로 쓴다. 환경 파일·비밀값을 만들거나 복사하지 않는다. `git stash` 금지.
- 커밋 메시지 끝에 `Co-Authored-By: Claude <noreply@anthropic.com>`.

**계획자 판단(설계가 비워 둔 것)** — 검토에서 바꿀 수 있다.

1. 공개 범위 토글은 고칠 때뿐 아니라 **처음 쓸 때도** 보인다. 처음부터 나만 보기로 남길 수 없으면 글이 잠깐이라도 친구에게 열리기 때문이다.
2. 완독 취소 시트의 `덮으며 남긴 글은 보관돼요.`는 글이 있는 책에서만 보인다.
3. 덮으며를 읽어 오지 못한 화면(prop이 `null`)에서는 권유도, 책 메뉴의 쓰기 줄도 띄우지 않는다. 저장이 덮어쓰기(upsert)라 있는 글을 모르고 지울 수 있어서다.
4. 내보내는 이미지(`ExcerptBooklet`)에는 덮으며를 싣지 않는다. 화면의 발췌집에만 놓는다.
5. 완독 직후 권유는 완독 시트를 닫고 새 시트로 띄운다(설계 9절이 맡긴 것).

## Review Focus

1. **친구에게 나만 보기 글의 흔적이 샌다** — 나만 보기 글이 있는 책과 글이 없는 책의 친구 응답이 완전히 같아야 한다. (Task 1 계약 `t.same`)
2. **읽는 중으로 돌린 책** — 친구는 공개 글도 못 읽고, 본인 화면에도 안 보이며, 다시 완독하면 권유 없이 글이 돌아온다. (Task 1 계약, Task 5 테스트)
3. **덮으며를 읽어 오지 못했을 때** — 권유와 메뉴 줄이 없어야 한다(있는 글을 덮어쓰지 않게). (Task 5 테스트)
4. **본문 경계** — 공백뿐인 글, 10,001자, 줄바꿈이 있는 글. 앞의 둘은 거절, 줄바꿈은 그대로 보인다. (Task 1 계약, Task 2 route 테스트, Task 4 테스트)
5. **쓰던 글 잃기** — 글을 쓰다 Esc·바깥 클릭·`다음에`로 닫으면 한 번 묻고, 저장이 실패하면 글이 남아 있다. 두 번 눌러도 한 번만 저장한다. (Task 3 테스트)

---

### Task 1: DB — `book_closings`와 RPC 셋

**Files:**
- Create: `supabase/migrations/20261201090000_book_closings.sql`
- Create: `supabase/tests/book_closings_contract.sql`, `supabase/tests/run-book-closings-contract.mjs`
- Modify: `supabase/tests/fixtures/prod-public-schema.json`, `types/supabase.d.ts`(수작업 관리 파일)
- 참고: `supabase/migrations/20261129090000_book_sentences.sql`, `supabase/tests/book_sentences_contract.sql`, `supabase/tests/run-book-sentences-contract.mjs`

**Interfaces — Produces:**

```sql
create table public.book_closings (
  user_book_id uuid primary key references public.user_books (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 10000 and body !~ '^[[:space:]]*$'),
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- 인덱스: book_closings_user_id_idx (user_id)
-- RLS 켬. authenticated는 select만, 정책 book_closings_select_own: user_id = (select auth.uid())

get_book_closing(p_user_book_id uuid) returns jsonb     -- stable, security definer
save_book_closing(p_user_book_id uuid, p_body text, p_is_private boolean, p_known_updated_at timestamptz) returns jsonb
delete_book_closing(p_user_book_id uuid, p_known_updated_at timestamptz) returns jsonb
```

`get_book_closing`의 응답:

| 보는 사람 | 응답 |
| --- | --- |
| 본인(완독 여부 무관) | `{"mode":"own","closing":{"body","isPrivate","createdAt","updatedAt"}}` 또는 `{"mode":"own","closing":null}` |
| 친구(`is_friend_with(owner)`), 책이 완독이고 글이 공개 | `{"mode":"friend","closing":{"body","createdAt"}}` |
| 친구, 그 밖의 모든 경우(글 없음·나만 보기·읽는 중) | `{"mode":"friend","closing":null}` |
| 남, 없는 책 | `{"mode":"none"}` |
| 로그인 안 함 | `raise exception 'Authentication required'` |

`save_book_closing`: 본인 책이 아니면 `invalid_book`, 완독이 아니면 `not_finished`, `p_body`가 null이거나 `char_length(btrim(p_body))`가 1~10000 밖이면 `invalid_body`. `p_is_private`가 null이면 false. 그다음 지금 글의 `updated_at`이 `p_known_updated_at`과 다르면(`is distinct from`, 글이 없으면 null과 비교) `stale_closing`을 던지고 아무것도 바꾸지 않는다. upsert하며 고칠 때는 `created_at`을 두고 `updated_at = now()`만 바꾼다. 끝에 `get_book_closing` 값을 돌려준다.
`delete_book_closing`: `invalid_book`, `not_finished`, `stale_closing` 같은 순서로 확인하고 행을 지운 뒤(없어도 오류 아님) `get_book_closing` 값을 돌려준다.
`p_known_updated_at`은 화면이 시트를 열 때 본 글의 `updatedAt`(글이 없다고 봤으면 null)이다. 오래된 탭이나 다른 기기가 있는 글을 모르고 덮어쓰거나 지우지 않게 한다.
실행 권한은 셋 다 `authenticated`만.

- [ ] **Step 1: 계약 테스트를 먼저 쓴다.** `book_sentences_contract.sql`의 도구(`t.as_user`, `t.eq`, `t.id`, `t.fails`)와 자료 넣는 방식을 그대로 따른다. 역할: A 주인, C 수락된 친구, D 남, G 탈퇴 유예 중인 계정. 책: B1 완독, B2 읽는 중, B3 완독(글 없음). 새 도구 `t.same(label, a jsonb, b jsonb)`는 두 값이 다르면 실패한다. 확인할 것:
  - A가 B1에 `'읽는 내내\n숨을 고르며'` 저장 → 본인 응답의 `body`가 줄바꿈까지 같고 `isPrivate` false. C는 `mode: friend`와 `body`·`createdAt` 두 키만, D는 `{"mode":"none"}`.
  - A가 나만 보기로 고침 → `created_at`은 그대로, C의 응답이 글 없는 B3에 대한 C의 응답과 `t.same`. 응답 글자에 본문과 `isPrivate`, `updatedAt`이 없다.
  - 공개로 되돌린 뒤 B1을 읽는 중으로(`is_finished = false`) → C는 `closing: null`, A 본인은 글이 그대로. A의 저장·지우기는 `not_finished`. 다시 완독으로 → C에게 다시 보인다.
  - 거절: B2에 저장(`not_finished`), C가 A의 B1에 저장(`invalid_book`), 공백뿐인 글·`repeat('가', 10001)`·null 본문(`invalid_body`). `repeat('가', 10000)`은 통과.
  - 지우기 → 본인 `closing: null`. 한 번 더 지워도 오류 없음.
  - G(유예 중)가 자기 완독 책에 저장 → 거절. G의 공개 글은 G의 친구에게 `{"mode":"none"}`(`is_friend_with`가 활성도 본다).
  - 책 지우기(`delete from user_books`) → 행이 함께 사라진다.
  - 권한: `authenticated`가 테이블에 insert/update/delete 하면 실패. C가 `select * from book_closings` 하면 0행. `anon`은 세 RPC를 실행하지 못한다.
- [ ] **Step 2:** `run-book-closings-contract.mjs`를 `run-book-sentences-contract.mjs`와 같은 모양으로 만들고 `node supabase/tests/run-book-closings-contract.mjs` → 실패(함수 없음) 확인.
- [ ] **Step 3:** 마이그레이션을 쓴다. `begin; … commit;`, 파일 머리에 무엇을·왜를 한국어 주석으로(이 책의 문장 파일과 같은 말투).
- [ ] **Step 4:** `node supabase/tests/run-book-closings-contract.mjs` → `통과: book_closings_contract.sql`. 이어 `npm run test:db` 전체 통과. 스키마 지문·권한·RLS를 나열하는 다른 계약이 새 테이블 때문에 실패하면 `prod-public-schema.json`에 `book_sentence_picks`와 같은 자리마다 `book_closings`(테이블·칸·제약·인덱스·정책·함수)를 더한다.
- [ ] **Step 5:** `types/supabase.d.ts`에 `book_closings` 테이블과 세 RPC(`Returns: Json`)를 `book_sentence_picks`·`get_book_sentence` 옆에 더한다. `npx tsc --noEmit` 통과.
- [ ] **Step 6: Commit** — `feat: 덮으며를 담는 테이블과 읽기·쓰기 RPC를 더한다`

---

### Task 2: lib과 API

**Files:**
- Create: `lib/book-closing/types.ts`, `server.ts`, `client.ts`, `model.ts`, `lib/book-closing/__tests__/{server,client,model}.test.ts`
- Create: `app/api/book-closings/route.ts`, `app/api/book-closings/__tests__/route.test.ts`
- Modify: `lib/monthly-sentence/api.ts`(`MESSAGES`)
- 참고: `lib/book-sentence/*`, `app/api/book-sentences/*`

**Interfaces — Consumes:** Task 1의 세 RPC와 응답 모양.

**Interfaces — Produces:**

```ts
// lib/book-closing/types.ts
export interface BookClosingText { body: string; createdAt: string }
export interface OwnBookClosingText extends BookClosingText { isPrivate: boolean; updatedAt: string }
export interface OwnBookClosing { mode: 'own'; closing: OwnBookClosingText | null }
export interface FriendBookClosing { mode: 'friend'; closing: BookClosingText | null }
export type BookClosing = OwnBookClosing | FriendBookClosing;

// lib/book-closing/model.ts
export const CLOSING_MAX = 10000;
/** 보여 줄 글 — 완독한 책일 때만. 아니면 null */
export function shownClosing(closing: BookClosing | null | undefined, isFinished: boolean): BookClosingText | null;
/** 본인 글의 나만 보기 여부(친구 응답이면 false) */
export function isOwnPrivate(closing: BookClosing | null | undefined): boolean;
/** ISO 시각 → KST 날짜 'YYYY-MM-DD' (lib/dates의 toKSTDateString 사용) */
export function closingDate(createdAt: string): string;

// lib/book-closing/server.ts — 실패하면 오류 코드만 로그에 남기고 null. mode가 none이어도 null
export async function fetchBookClosing(userBookId: string): Promise<BookClosing | null>;

// lib/book-closing/client.ts — 실패하면 BookClosingSaveError, SessionExpiredError는 그대로
// stale: 다른 화면이 그새 글을 바꿔 거절됐다(응답 code가 'stale_closing')
export class BookClosingSaveError extends Error { constructor(readonly userMessage: string | null, readonly stale = false) }
export async function saveBookClosing(userBookId: string, body: string, isPrivate: boolean, knownUpdatedAt: string | null): Promise<OwnBookClosing>;
export async function deleteBookClosing(userBookId: string, knownUpdatedAt: string | null): Promise<OwnBookClosing>;
```

API: `PUT /api/book-closings` 본문 `{userBookId, body, isPrivate, knownUpdatedAt}` → `{closing: OwnBookClosing}`. `DELETE /api/book-closings` 본문 `{userBookId, knownUpdatedAt}` → `{closing: OwnBookClosing}`. RPC에는 `body.trim()`과 `knownUpdatedAt` 글자를 그대로 넘긴다. 응답 헤더는 `sentenceHeaders`(저장 금지). 로그인 안 했으면 `unauthorized(sentenceHeaders)`.

- 입력 검사(400): `userBookId`가 uuid가 아니면 `책을 확인해 주세요.`, `body`가 문자열이 아니거나 `body.trim()`의 길이가 1~`CLOSING_MAX` 밖이면 `글을 확인해 주세요. 10,000자까지 남길 수 있어요.`, `isPrivate`가 boolean이 아니면 `공개 범위를 확인해 주세요.`, `knownUpdatedAt`이 null도 날짜로 읽히는 문자열도 아니면 `다시 열어서 시도해 주세요.`
- `MESSAGES`에 더할 것: `not_finished: '다 읽은 책에만 남길 수 있어요.'`, `invalid_body: '글을 확인해 주세요. 10,000자까지 남길 수 있어요.'`, `stale_closing: '다른 곳에서 이 책의 덮으며가 바뀌었어요. 쓰던 글을 따로 옮겨 두고, 닫았다 다시 열어 주세요.'`. 알려진 예외의 400 응답에는 예외 이름을 `code`로 함께 담는다.
- `rpcFailure` fallback: PUT `덮으며를 남기지 못했어요. 잠시 뒤 다시 해 주세요.`, DELETE `덮으며를 지우지 못했어요. 잠시 뒤 다시 해 주세요.`, 라벨 `'Book closing API failed:'`

- [ ] **Step 1: 실패하는 테스트.** `app/api/book-sentences/__tests__`와 `lib/book-sentence/__tests__`의 mock 방식을 따른다.
  - route: 비로그인 401, 위 400 세 가지와 공백뿐인 본문·10,001자 본문, RPC가 `not_finished`를 던지면 400과 그 문구, 모르는 오류면 500과 fallback, 성공하면 `{closing}`과 RPC 인자(`p_user_book_id`, `p_body`, `p_is_private`). DELETE도 400·성공.
  - server: `own`/`friend`는 그대로, `none`과 RPC 오류는 null.
  - client: 성공 값, 400이면 `userMessage`가 서버 문구, 500이면 null.
  - model: `shownClosing(own 글, false)`는 null, `shownClosing(friend 글, true)`는 글, `shownClosing(null, true)`는 null. `closingDate('2026-12-31T15:30:00Z')`는 `'2027-01-01'`.
- [ ] **Step 2:** `npx vitest run lib/book-closing app/api/book-closings` → 실패 확인.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** 같은 명령 → 통과. `npx tsc --noEmit`, `npm run lint` 통과.
- [ ] **Step 5: Commit** — `feat: 덮으며를 읽고 남기는 서버 함수와 API를 더한다`

---

### Task 3: 쓰는 시트 `ClosingSheet`

**Files:**
- Create: `components/book-closing/ClosingSheet.tsx`, `components/book-closing/__tests__/closing-sheet.test.ts`
- 참고: `components/ui/Sheet.tsx`, `components/ui/Textarea.tsx`(`variant="line"`), `components/entries/Switch.tsx`, `components/entries/EntryFormBody.tsx:274-292`(나만 보기 줄의 모양), `components/books/buttonStyles.ts`, `hooks/useActionLock.ts`

**Interfaces — Consumes:** `saveBookClosing`, `deleteBookClosing`, `BookClosingSaveError`, `OwnBookClosing`, `OwnBookClosingText`, `CLOSING_MAX`.

**Interfaces — Produces:**

```ts
export default function ClosingSheet(props: {
  open: boolean;
  onClose: () => void;
  userBookId: string;
  /** 고칠 글. 없으면 새로 쓴다 */
  initial: OwnBookClosingText | null;
  /** 완독 직후의 권유로 열렸는가 */
  invite?: boolean;
  /** 남기거나 고친 뒤 — 시트는 부르는 쪽이 닫는다 */
  onSaved: (next: OwnBookClosing) => void;
  onDeleted: (next: OwnBookClosing) => void;
}): JSX.Element;
```

동작과 문구:

| 상태 | 시트 제목 | 입력 라벨 | 버튼 |
| --- | --- | --- | --- |
| 권유(`invite`, 글 없음) | `다 읽은 책으로 꽂았어요.` | `이 책을 덮으며 남길 말이 있나요?` | `다음에`(보조) · `남기기`(주요) |
| 책 메뉴에서 새로 쓰기 | `덮으며` | `이 책을 덮으며 남기는 글` | `남기기` |
| 고치기(`initial` 있음) | `덮으며` | `이 책을 덮으며 남기는 글` | `지우기`(danger 글 버튼) · `고쳐 남기기` |

- 입력은 `Textarea variant="line"`, `maxLength={CLOSING_MAX}`, 열리면 입력에 초점. 내용이 공백뿐이면 주요 버튼이 꺼져 있다.
- 나만 보기 줄은 `EntryFormBody`와 같은 모양(`Switch`, 라벨 `나만 보기`). 도움말: 켜면 `나만 볼 수 있어요.`, 끄면 `친구가 볼 수 있어요.` 기본은 `initial?.isPrivate ?? false`.
- 저장 중: 주요 버튼 `남기는 중…`, 모든 버튼·입력 잠금, 닫기 무시(`useActionLock`). 실패하면 시트와 글을 그대로 두고 `role="alert"`로 `error.userMessage ?? '덮으며를 남기지 못했어요. 잠시 뒤 다시 해 주세요.'`. `SessionExpiredError`면 문구 없이 그대로 둔다.
- 쓰던 글이 처음 값과 다른데(본문 또는 나만 보기) 닫으려 하면(Esc·바깥·닫기 버튼·`다음에`) 시트 안이 확인으로 바뀐다: `쓰던 글을 버릴까요?` / `계속 쓰기`(기본 초점) · `버리기`. 바뀐 것이 없으면 바로 닫는다.
- `지우기`를 누르면 시트 안이 확인으로 바뀐다: `덮으며 남긴 글을 지울까요?` / `지운 글은 되돌릴 수 없어요.` / `그대로 두기`(기본 초점) · `지우기`. 지우는 중 `지우는 중…`. 실패 문구 `덮으며를 지우지 못했어요. 잠시 뒤 다시 해 주세요.`
- 시트가 닫혔다 다시 열리면 입력·확인 상태가 `initial`로 돌아간다.

- [ ] **Step 1: 실패하는 테스트**(client mock, `@/components/ui/Sheet`는 `open`일 때 children과 제목을 그리고 `onClose`를 부를 닫기 버튼을 두는 간단한 mock):
  - 권유: 제목·라벨·`다음에`가 보이고, 빈 입력에서 `남기기`는 disabled.
  - 글을 쓰고 `남기기` → `saveBookClosing('ub1', '글', false, null)` 한 번, `onSaved`가 응답 값으로 불린다. 저장이 끝나기 전에 한 번 더 눌러도 호출은 한 번.
  - 나만 보기를 켜고 남기면 세 번째 인자가 true.
  - 저장 실패(`BookClosingSaveError('다 읽은 책에만 남길 수 있어요.')`) → 그 문구가 alert로, 입력 값이 그대로.
  - 글을 쓴 뒤 닫기 → `쓰던 글을 버릴까요?`가 보이고 `onClose`는 아직 안 불림. `계속 쓰기` → 글이 그대로. `버리기` → `onClose`.
  - 아무것도 안 쓰고 `다음에` → 바로 `onClose`.
  - 고치기: 입력에 `initial.body`, 버튼 `고쳐 남기기`·`지우기`. `지우기` → 확인 → `지우기` → `deleteBookClosing('ub1', initial.updatedAt)`, `onDeleted`.
  - `invite`가 아니면 `다음에`가 없다.
- [ ] **Step 2:** `npx vitest run components/book-closing` → 실패 확인.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** 통과. `npx tsc --noEmit`, `npm run lint`.
- [ ] **Step 5: Commit** — `feat: 덮으며를 쓰고 고치고 지우는 시트를 더한다`

---

### Task 4: 책 상세 원고 끝에 덮으며 보이기(내 책·친구 책)

**Files:**
- Create: `components/book-closing/BookClosingNote.tsx`, `components/book-closing/__tests__/book-closing-note.test.ts`
- Modify: `components/books/BookDetailContent.tsx`, `app/(app)/books/[book_id]/(detail)/page.tsx`, `app/(app)/social/u/[nicknameAndTag]/books/[bookId]/page.tsx`
- Test: `components/books/__tests__/book-detail-closing.test.ts`(새 파일, `book-detail-sentence.test.ts`의 mock 틀을 따른다)

**Interfaces — Consumes:** `fetchBookClosing`, `BookClosing`, `shownClosing`, `isOwnPrivate`, `closingDate`.

**Interfaces — Produces:**

```ts
// components/book-closing/BookClosingNote.tsx
export default function BookClosingNote(props: { body: string; createdAt: string; isPrivate?: boolean }): JSX.Element;

// BookDetailContent Props에 추가
/** 덮으며 — 읽어 오지 못했으면 null */
closing?: BookClosing | null;
```

- `BookClosingNote`: `<section aria-label="덮으며">`. 위에 헤어라인(`border-t border-hairline`), 여백 쪽에 작은 라벨 `덮으며`(`font-sans text-overline text-ink-sub`)와 쓴 날(`shortDate(closingDate(createdAt))`, `EntryCard`의 날짜와 같은 `font-mono` 모양), 본문은 `whitespace-pre-wrap break-words font-serif text-[20px] leading-[1.65] text-ink`. `isPrivate`면 날짜 옆에 `나만 보기`. 좋아요·댓글·링크 없음. 칸 배치는 `EntryCard`의 마진 노트 배치(모바일 위아래, lg 좌우)를 따른다.
- `BookDetailContent`: `closing` prop을 `sentence`와 같은 방식(`useState` + 이전 prop 비교)으로 상태 `bookClosing`에 담는다. `manuscript()` 안에서 `shownClosing(bookClosing, isFinished)`가 있으면 기록 목록 **뒤**에 `BookClosingNote`를 그린다 — 정렬 방향과 무관하고, `처음 남긴 기록이에요` 줄보다도 뒤다. 기록이 0건인 책에서도(빈 안내 아래) 보인다. 고르기 상태(`picking`)에서는 그리지 않는다.
- 두 page: `fetchBookSentence` 옆에서 `fetchBookClosing(userBook.id)` / `fetchBookClosing(book.id)`를 `Promise.all`로 함께 부르고 `closing`으로 넘긴다. 주석으로 "곁다리 — 읽지 못해도 책은 열린다"를 남긴다.

- [ ] **Step 1: 실패하는 테스트.**
  - note: 본문의 줄바꿈이 텍스트에 그대로 있고, `2026-12-31T15:30:00Z`가 KST 날짜(1월 1일)로 보이며, `isPrivate`일 때만 `나만 보기`가 있다.
  - detail: 완독 책 + own 글 → `덮으며` 구역이 마지막 기록 뒤에 있다(정렬을 바꿔도 뒤). 읽는 중인 책 + own 글 → 구역 없음. `closing={null}`이거나 `closing: null`이면 구역도 `덮으며`라는 글자도 없다. 친구 화면(`isFriend`) + friend 글 → 구역이 있고 `나만 보기`가 없다.
- [ ] **Step 2:** `npx vitest run components/book-closing components/books/__tests__/book-detail-closing.test.ts` → 실패 확인.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** 통과. `npx vitest run components/books`(기존 책 상세 테스트 포함) 통과, `npx tsc --noEmit`, `npm run lint`.
- [ ] **Step 5: Commit** — `feat: 책 상세 원고 끝에 덮으며를 놓는다`

---

### Task 5: 쓰는 길 — 완독 직후 권유, 책 메뉴, 완독 취소·책 지우기 문구

**Files:**
- Modify: `components/books/BookDetailContent.tsx`, `components/books/BookActionsMenu.tsx`, `components/books/UnfinishBookSheet.tsx`
- Test: `components/books/__tests__/book-detail-closing.test.ts`(이어 쓰기), `components/books/__tests__/book-actions-menu-closing.test.ts`(새 파일)

**Interfaces — Consumes:** `ClosingSheet`, Task 4의 `bookClosing` 상태.

**Interfaces — Produces:**

```ts
// BookActionsMenu props에 추가
/** 넘기면 다 읽은 책 메뉴에 '책 후기 쓰기'(has면 '책 후기 고치기')가 생긴다. 누르면 메뉴를 닫고 부른다 */
closing?: { has: boolean; onOpen: () => void };

// UnfinishBookSheet props에 추가
hasClosing?: boolean;
```

- `BookDetailContent`:
  - 상태 `closingSheet: 'invite' | 'edit' | null`.
  - `useMarkAsFinished`의 `onFinish`: `setIsFinished(true); setFinishOpen(false);` 뒤, `bookClosing?.mode === 'own' && bookClosing.closing === null`이면 `setClosingSheet('invite')`(토스트 없음), 아니면 지금처럼 `toast.success('다 읽은 책으로 꽂았어요.')`.
  - `BookActionsMenu`에 `closing={isFinished && bookClosing?.mode === 'own' ? { has: !!bookClosing.closing, onOpen: () => setClosingSheet('edit') } : undefined}`.
  - `ClosingSheet`를 `!isFriend` 묶음에 둔다: `open={closingSheet !== null}`, `invite={closingSheet === 'invite'}`, `initial={bookClosing?.mode === 'own' ? bookClosing.closing : null}`.
  - `onSaved(next)`: `setBookClosing(next)`, 시트 닫기, 토스트 — 새 글이면 `덮으며 남겼어요.`, 고친 글이면 `덮으며를 고쳤어요.`, `next.closing?.isPrivate`면 `{ description: '나만 보여요' }`. 이어 `router.refresh()`.
  - `onDeleted(next)`: `setBookClosing(next)`, 시트 닫기, `toast.success('덮으며 남긴 글을 지웠어요.')`, `router.refresh()`.
  - 서버 prop이 다시 와도 방금 저장한 값이 옛 값으로 덮이지 않아야 한다(`sentence`와 같은 방식이면 충분하다).
- `BookActionsMenu`: `isFinished && closing`일 때 `발췌집 펼치기`·책갈피 줄 다음, `이 책의 문장 고르기` 앞에 줄을 둔다. 아이콘 `PenLine`, 글 `책 후기 쓰기` / `책 후기 고치기`. 누르면 `setMenuOpen(false)` 뒤 `closing.onOpen()`(완독 취소 줄과 같은 방식). `UnfinishBookSheet`에 `hasClosing={closing?.has}`를 넘긴다.
- `UnfinishBookSheet`: `hasClosing`이면 본문 문단 뒤에 문장 하나를 더한다 — `덮으며 남긴 글은 보관돼요.`
- 책 지우기 확인 문구(`BookActionsMenu`): 첫 문단을 `이 책과 남긴 문장·생각, 덮으며 남긴 글이 모두 지워져요. 덧붙인 생각, 댓글과 좋아요도 함께 지워져요.`로 바꾼다. 컴포넌트 머리 주석도 맞춘다.

- [ ] **Step 1: 실패하는 테스트**(`ClosingSheet`는 props를 드러내는 mock, `useMarkAsFinished`는 `finish`가 `onFinish`를 바로 부르는 mock):
  - 읽는 중인 책 + `closing: {mode:'own', closing:null}` → 완독하면 시트가 `invite`로 열리고 토스트는 없다.
  - 읽는 중인 책 + own 글 있음(다시 완독) → 시트 없이 토스트 `다 읽은 책으로 꽂았어요.`, 원고 끝에 글이 보인다.
  - `closing={null}`(읽어 오지 못함) → 완독하면 토스트만, 메뉴에 덮으며 줄 없음.
  - `onSaved`를 부르면 원고 끝에 새 글이 보이고 토스트 `덮으며 남겼어요.`, 나만 보기면 description `나만 보여요`. 고치기에서 부르면 `덮으며를 고쳤어요.`
  - `onDeleted` → 구역이 사라지고 토스트.
  - menu: 완독 + `closing.has=false` → `책 후기 쓰기`, true → `책 후기 고치기`, 읽는 중이거나 `closing` 없음 → 줄 없음. 누르면 `onOpen` 한 번. 완독 취소 시트에 `hasClosing`일 때만 `덮으며 남긴 글은 보관돼요.` 책 지우기 확인에 `덮으며 남긴 글`.
- [ ] **Step 2:** `npx vitest run components/books` → 실패 확인.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** 통과. `npm test` 전체, `npx tsc --noEmit`, `npm run lint`.
- [ ] **Step 5: Commit** — `feat: 완독 직후와 책 메뉴에서 덮으며를 남긴다`

---

### Task 6: 책별 발췌집의 판권 앞에 덮으며 한 장

**Files:**
- Modify: `components/books/ExcerptReader.tsx`, `app/(app)/books/[book_id]/excerpts/page.tsx`
- Test: `components/books/__tests__/excerpt-closing.test.ts`(새 파일, `excerpt-cover-sentence.test.ts`의 틀을 따른다)

**Interfaces — Consumes:** `fetchBookClosing`, `shownClosing`, `closingDate`, `BookClosingText`.

**Interfaces — Produces:** `ExcerptReaderProps`에 `closing?: BookClosingText | null`(없으면 지금 모양 그대로).

- page: `fetchBookSentence`와 `fetchBookClosing(data.userBookId)`를 `Promise.all`로 부르고, `shownClosing(result, true)`를 `closing`으로 넘긴다(이 화면은 완독한 책만 연다).
- `ExcerptReader`: 문장 묶음(또는 빈 안내) 뒤, 판권(`border-t border-ink`) 앞에 `<section aria-label="덮으며">`를 간지 한 장(`vellum-slip`, `lg:max-w-[500px]`)으로 놓는다. 위에 라벨 `덮으며`(`font-sans text-[13px] font-semibold tracking-[0.16em] text-ink-sub`, 표제지의 `발췌집` 라벨과 같은 모양), 본문 `whitespace-pre-wrap break-words font-serif text-[17px] leading-[1.7] text-ink`, 아래 오른쪽에 쓴 날(`ExcerptSlip`의 날짜와 같은 모양, `monthDay(closingDate(createdAt), today)`). 글 전체를 보인다(접지 않는다). 문장이 0개인 발췌집에도 놓인다.
- `ExportExcerptsButton`·`ExcerptBooklet`은 건드리지 않는다.

- [ ] **Step 1: 실패하는 테스트:** `closing`이 있으면 `덮으며` 구역이 문장 묶음 뒤·판권 앞(DOM 순서)에 있고 본문 줄바꿈이 그대로다. 없으면 구역이 없다. `ExportExcerptsButton` mock이 받는 props에 `closing`이 없다.
- [ ] **Step 2:** `npx vitest run components/books/__tests__/excerpt-closing.test.ts` → 실패 확인.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** 통과. `npx vitest run components/books`, `npx tsc --noEmit`, `npm run lint`.
- [ ] **Step 5: Commit** — `feat: 발췌집의 판권 앞에 덮으며를 놓는다`

---

### Task 7: 문서

**Files:**
- Modify: `AGENTS.md`, `docs/operations/privacy-release.md`, `docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md`

- [ ] **Step 1:** `AGENTS.md` — 제품 철학의 회고 목록(`책마다 놓이는 한 문장` 뒤)에 `책을 덮으며 남긴 글`을 더하고, "코드 탐색과 실행"에 한 줄: 덮으며는 `components/book-closing/`, `lib/book-closing/`, `app/api/book-closings/`이고, 완독한 책에만 쓰며 나만 보기 글은 친구에게 자리도 보이지 않는다.
- [ ] **Step 2:** `docs/operations/privacy-release.md` — "이 책의 문장" 절과 같은 짜임으로 `## 덮으며 (2026-12-01, 코드 머지 전)` 절을 더한다: 친구 열람 규칙(공개 글·완독·친구·활성 계정이 모두 맞을 때만, 아니면 글 없는 책과 같은 응답), 응답이 저장되지 않는 것(`sentenceHeaders`), 적용 순서(마이그레이션 `20261201090000_book_closings.sql`을 코드보다 먼저 — 새 객체뿐이라 안전), 미검증(두 계정 실화면, 나만 보기로 바꾼 직후 친구 쪽 브라우저·PWA 캐시, iOS 설치형 PWA 키보드), 코드를 되돌릴 때(테이블은 남겨도 옛 코드가 읽지 않는다).
- [ ] **Step 3:** 설계 문서 — 상태 줄에 "덮으며 구현 중(계획: `../plans/2026-12-01-book-closing.md`)"을 더하고, 3.2·3.5에 이 계획의 계획자 판단 다섯 가지를 *(계획자 판단)* 표시로 한 줄씩 반영한다.
- [ ] **Step 4:** 문서 속 경로가 실제 파일과 맞는지 확인하고 `npx prettier --check` 대상 파일 통과.
- [ ] **Step 5: Commit** — `docs: 덮으며의 자리와 친구 열람 규칙을 적는다`

---

### Task 8: 실화면 확인과 Draft PR

**Files:** 확인에서 고친 파일만.

- [ ] **Step 1: 전체 검사** — `npm test`, `npm run test:db`, `npx tsc --noEmit`, `npm run lint`. `npm run build`는 환경값이 없으면 실패한다 — 값을 만들지 말고 미검증으로 적는다(Vercel 미리보기 배포가 대신한다).
- [ ] **Step 2: 브라우저 확인**(로컬 Playwright, Supabase 응답을 가로채는 기존 방식 또는 테스트 견본 화면). 모바일 폭(390)과 데스크톱, 라이트·다크, 키보드로:
  - 완독 → 권유 시트 → `다음에` / 글 쓰고 `남기기` → 원고 끝에 보임.
  - 책 메뉴 `책 후기 고치기` → 나만 보기 켜기 → `고쳐 남기기`. `지우기` 확인.
  - 쓰던 글이 있을 때 Esc → 확인. Tab 순서, 열릴 때·닫힐 때 초점.
  - 긴 글(수천 자)과 줄바꿈이 원고 끝·발췌집에서 넘치지 않는지.
  - 완독 취소 시트의 보관 문구, 취소 뒤 원고 끝에서 사라짐.
  - 화면에서 찾은 문제는 고치고 테스트를 더해 따로 커밋한다.
- [ ] **Step 3:** `git push -u origin feat/book-closing`, Draft PR을 만든다. 제목과 본문은 행동의 언어로(AGENTS.md의 본문 구성). 본문에 반드시 적는다: 계획자 판단 다섯 가지, **프로덕션 마이그레이션이 아직 적용되지 않았고 미리보기도 프로덕션 DB를 쓰므로 적용 전에는 덮으며 저장이 실패한다는 것**, 미검증(두 계정 실화면, PWA 캐시, iOS 실기기, 로컬 build).
- [ ] **Step 4:** Notion 이슈 [이 책의 문장과 완독 리뷰](https://app.notion.com/p/426eedeede8681c19b73d4f5aea99925)의 진행 메모와 PR 칸을 갱신한다(claude.ai Notion 커넥터). 상태는 `In Review`.
- [ ] **Step 5: 멈춘다.** 프로덕션 마이그레이션 적용과 머지는 사용자의 승인을 받은 뒤에만 한다.
