# 이 책의 문장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 책마다 대표 문장 하나가 책 상세의 표지 위 간지와 책별 발췌집 표제지에 놓이고, 독자는 기록 메뉴나 책 메뉴에서 그 문장을 고르거나 자동으로 되돌린다.

**Architecture:** 달마다 한 문장과 같은 구조다. 고른 것만 담는 테이블 `book_sentence_picks`를 두고, 어떤 문장이 놓이는지는 DB 함수가 정한다(고른 문장 → `monthly_sentence_settings.rule`의 자동 기준, 친구에게는 공개 기록 안에서 다시). 화면은 서버가 정한 `entryId`만 받아 이미 가진 기록 목록에서 문장을 찾는다.

**Tech Stack:** Next.js 16 App Router, React 19, Supabase(PostgreSQL RLS + SECURITY DEFINER RPC), Vitest + Testing Library, PGlite DB 계약 테스트(`npm run test:db`).

**Spec:** `docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md` 2절·5.1절·7절·8절. 이 계획은 설계의 PR 1(이 책의 문장)만 다룬다. 덮으며와 해마다 일기장은 각각 따로 계획을 쓴다.

## Global Constraints

- 작업은 별도 worktree의 `feat/book-sentence` 브랜치에서 한다. PR #185(설계 문서)가 머지됐으면 `origin/main`에서, 아니면 `origin/docs/book-sentence-closing-yearly-design`에서 가른다.
- 정해지는 순서는 `고른 문장 → 자동 기준` 둘뿐이다. 달의 발췌집 표지는 끼지 않는다.
- 자동 기준은 `monthly_sentence_settings.rule`(`likes` 기본 · `reflections` · `recent`)을 그대로 쓴다. 새 설정·새 기준을 만들지 않는다.
- 후보는 그 책의 기록 중 `quote ~ '[^[:space:]]'`인 기록이다. 완독 여부와 무관하다.
- 친구에게 가는 응답에는 비공개 기록의 id·문장, `source`, `friendFallback`이 없어야 한다. 친구 화면에 "고른 문장/자동" 구분을 그리지 않는다.
- 테이블은 본인 `select`만 열고 쓰기와 친구 읽기는 RPC로만 한다. SECURITY DEFINER 함수는 `set search_path = ''`, `revoke all ... from public, anon`을 지킨다. 쓰기 RPC는 `perform public.assert_account_active();`로 시작한다.
- 마이그레이션은 새 객체만 더한다. `monthly_sentence_resolve` 등 기존 함수를 고치지 않는다(자동 기준 식은 복사하고, 두 함수에 서로를 가리키는 주석을 단다).
- 문구(정확히 이대로): 기록 메뉴 `이 책의 문장으로` / `이 책의 문장에서 내리기`, 책 메뉴 `이 책의 문장 고르기`, 고르기 안내 `이 책의 문장을 골라 주세요`, `취소`, `자동으로 두기`, 토스트 `이 책의 문장으로 골랐어요` / `이 책의 문장에서 내렸어요` / `자동으로 두었어요`, 실패 `문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.`, 공개 안내 `나만 보여요 · 친구에게는 다른 문장이 보여요` / `나만 보여요`.
- 색·서체는 토큰만 쓴다(`text-ink`, `text-ink-sub`, `border-hairline`, `text-accent`, `font-serif`, `font-sans`). 그림자·임의 hex·`dark:` 분기를 더하지 않는다. 아이콘은 `lucide-react`, `strokeWidth={1.75}`.
- 비밀값·환경 파일을 복사하거나 출력하지 않는다. 프로덕션 마이그레이션 적용은 이 계획의 범위가 아니다(머지 때 사용자가 정한다).
- 커밋 메시지는 한국어 행동 문장(`feat: …`)이고 끝에 `Co-Authored-By: Claude <noreply@anthropic.com>`을 붙인다.

## Review Focus

1. **고른 뒤 나만 보기로 바꾼 기록** — 친구에게는 자동 기준의 공개 문장이 가고, 본인에게는 `friendFallback`이 채워져야 한다. (Task 1 계약)
2. **고른 기록의 문장이 지워지거나 다른 책으로 옮겨진 경우** — 선택은 남아 있어도 읽을 때 무시하고 자동 기준으로 넘어간다. 되돌리면 다시 살아난다. (Task 1 계약)
3. **공개 문장이 하나도 없는 책을 친구가 볼 때** — `entryId`가 null이고 간지는 지금처럼 공개된 최근 기록을 보인다. 빈 간지가 되면 안 된다. (Task 1 계약, Task 2 `slipEntry`)
4. **서버가 정한 `entryId`가 화면이 가진 기록 목록에 없을 때**(PostgREST 행 상한으로 잘린 긴 책, 방금 지운 기록) — 간지는 최근 기록으로 물러나고 오류를 내지 않는다. (Task 2 `slipEntry`)
5. **고르는 중 저장 실패·연타** — 고르기 상태가 유지되고 다시 누를 수 있으며, 저장 중 두 번 눌러도 요청은 한 번이다. (Task 5 컴포넌트 테스트)

---

### Task 1: DB — 고른 문장 테이블과 읽기·쓰기 RPC

**Files:**
- Create: `supabase/migrations/20261129090000_book_sentences.sql`
- Create: `supabase/tests/book_sentences_contract.sql`
- Create: `supabase/tests/run-book-sentences-contract.mjs` (`run-monthly-sentences-contract.mjs`를 그대로 따르고 파일 이름만 바꾼다)
- Modify: `npm run test:db`가 새 테이블 때문에 실패하는 기존 계약(예: `run-api-grants-contract.mjs`, `run-private-tables-rls-contract.mjs`의 테이블 목록)

**Interfaces:**
- Consumes: `public.monthly_sentence_settings`, `public.monthly_sentence_reflections_on(uuid)`, `public.is_friend_with(uuid)`, `public.is_account_active(uuid)`, `public.assert_account_active()` (모두 기존)
- Produces:
  - `public.book_sentence_picks (user_book_id uuid primary key → user_books on delete cascade, user_id uuid not null → profiles on delete cascade, entry_id uuid not null → entries on delete cascade, created_at timestamptz not null default now())`, `entry_id`·`user_id` 인덱스, 정책 `book_sentence_picks_select_own`
  - 내부 `public.book_sentence_resolve(p_owner uuid, p_user_book_ids uuid[], p_friend boolean) returns table (user_book_id uuid, entry_id uuid, source text)` — `p_user_book_ids`가 null이면 그 사람의 모든 책. 후보가 있는 책만 돌려준다. `source`는 `'picked' | 'auto'`. 아무도 직접 부르지 못한다(해마다 일기장 RPC가 나중에 쓴다).
  - `public.get_book_sentence(p_user_book_id uuid) returns jsonb` (authenticated)
    - 본인: `{"mode":"own","entryId":uuid|null,"source":"picked"|"auto"|null,"friendFallback":"other"|"none"|null}`
    - 친구: `{"mode":"friend","entryId":uuid|null}`
    - 그 밖(남, 없는 책): `{"mode":"none"}`
  - `public.set_book_sentence(p_user_book_id uuid, p_entry_id uuid) returns jsonb` (authenticated) — `p_entry_id`가 null이면 선택을 지운다. 바뀐 뒤의 본인 모양(`mode: 'own'`)을 돌려준다. 내 책이 아니면 `invalid_book`, 그 책의 문장 있는 내 기록이 아니면 `invalid_entry` 예외.

`friendFallback`은 `source = 'picked'`이고 그 기록이 `is_private`일 때만 채운다: 그 책에 공개 문장이 있으면 `'other'`, 없으면 `'none'`.

- [ ] **Step 1: 계약 SQL을 쓴다 (`book_sentences_contract.sql`)**

`monthly_sentences_contract.sql`의 도구(`t.as_user`, `t.eq`, `t.id`, `t.no_trace`)와 자료 넣는 방식을 따른다. 역할은 A(주인), C(수락된 친구), D(남). 책 셋을 둔다: B1(공개 문장 q1·q2, 비공개 문장 p1, 생각만 있는 기록 n1), B2(비공개 문장 p2뿐), B3(기록 없음). 각 줄은 `t.eq(라벨, 실제, 기대)`로 단언한다.

| 라벨 | 상황 | 기대 |
| --- | --- | --- |
| auto-likes | A, B1, 고르지 않음, q1에 좋아요 2·q2에 1 | `{"mode":"own","entryId":q1,"source":"auto","friendFallback":null}` |
| auto-recent | A가 기준을 `recent`로 | `entryId`가 날짜가 가장 늦은 문장 |
| auto-reflections-off | 기준 `reflections`, 이어 남긴 생각 꺼짐 | `recent`와 같은 결과 |
| pick-public | A가 `set_book_sentence(B1, q2)` | 반환과 `get` 모두 `entryId=q2, source='picked', friendFallback=null` |
| pick-private-other | A가 `set_book_sentence(B1, p1)` | `entryId=p1, source='picked', friendFallback='other'` |
| friend-skips-private | 위 상태에서 C가 `get_book_sentence(B1)` | `{"mode":"friend","entryId":<자동 기준의 공개 문장>}`, `t.no_trace` 통과 |
| pick-private-none | A가 `set_book_sentence(B2, p2)` | `friendFallback='none'` |
| friend-no-public | C가 `get_book_sentence(B2)` | `{"mode":"friend","entryId":null}` |
| later-private | A가 q2를 고른 뒤 q2를 `is_private = true`로 | A: `friendFallback='other'`, C: q2가 아닌 공개 문장 |
| quote-cleared | A가 q2를 고른 뒤 q2의 `quote`를 null로 | A: `source='auto'`, 다른 문장. `quote`를 되돌리면 다시 `picked` |
| moved-book | A가 q2를 고른 뒤 q2의 `user_book_id`를 B3으로 | B1은 `source='auto'`, B3은 q2가 `auto`로 |
| entry-deleted | 고른 기록을 지움 | `book_sentence_picks`에 그 줄이 없다 |
| unset | `set_book_sentence(B1, null)` | `source='auto'` |
| no-quotes | A, B3(기록 없음) | `{"mode":"own","entryId":null,"source":null,"friendFallback":null}` |
| stranger | D가 `get_book_sentence(B1)` | `{"mode":"none"}` |
| invalid-entry | A가 n1(문장 없음)·B2의 기록을 B1에 고름 | 예외 `invalid_entry` |
| invalid-book | C가 `set_book_sentence(B1, q1)` | 예외 `invalid_book` |
| inactive-liker | q2에 탈퇴 유예 중인 계정의 좋아요만 3개 | 자동 기준이 q1 그대로 |
| table-rls | C가 `select * from book_sentence_picks` | 0줄. `insert`는 권한 오류 |
| anon | `anon` 역할로 두 RPC 호출 | 실행 권한 오류 |

- [ ] **Step 2: 실패를 확인한다**

Run: `node supabase/tests/run-book-sentences-contract.mjs`
Expected: `실패: book_sentences_contract.sql` (`function public.get_book_sentence(uuid) does not exist`)

- [ ] **Step 3: 마이그레이션을 쓴다**

`20261113090000_monthly_sentences.sql`의 문체(머리 주석, `begin; … commit;`, 권한 줄)를 따른다. `book_sentence_resolve`는 `monthly_sentence_resolve`의 `cfg`·`scored`·`auto` 식을 복사하되 묶는 단위를 달(`m`)에서 `user_book_id`로 바꾸고 `cover` CTE를 뺀다. 동점 순서는 같다: `score desc, date desc, created_at desc nulls last, id desc`. `picked`는 `book_sentence_picks p join cand c on c.id = p.entry_id and c.user_book_id = p.user_book_id`다. `get_book_sentence`의 본인/친구 판정은 `get_monthly_sentences`와 같다(`p_owner is not distinct from auth.uid()`, 아니면 `is_friend_with`).

- [ ] **Step 4: 통과를 확인한다**

Run: `node supabase/tests/run-book-sentences-contract.mjs`
Expected: `통과: book_sentences_contract.sql`

- [ ] **Step 5: 전체 계약을 돌리고, 새 테이블 때문에 실패한 계약의 목록을 고친다**

Run: `npm run test:db`
Expected: 마지막 줄이 `N/N 통과`. 실패한 계약이 테이블·함수 목록을 열거하고 있으면 `book_sentence_picks`(본인 읽기 전용 테이블)와 새 RPC 둘을 `monthly_sentence_picks`와 같은 분류로 더한다.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20261129090000_book_sentences.sql supabase/tests
git commit -m "feat: 책마다 놓일 문장을 DB가 정하고, 고른 문장을 기억한다"
```

---

### Task 2: 타입·계산·서버 조회·저장 API

**Files:**
- Create: `lib/book-sentence/types.ts`, `lib/book-sentence/model.ts`, `lib/book-sentence/server.ts`, `lib/book-sentence/client.ts`
- Create: `app/api/book-sentences/route.ts`
- Test: `lib/book-sentence/__tests__/model.test.ts`, `lib/book-sentence/__tests__/server.test.ts`, `app/api/book-sentences/__tests__/route.test.ts`

**Interfaces:**
- Consumes: Task 1의 `get_book_sentence`, `set_book_sentence`. `lib/monthly-sentence/api.ts`의 `badRequest`, `readJsonObject`, `rpcFailure`, `sentenceHeaders`. `lib/share/validation`의 `isUuid`.
- Produces:

```ts
// types.ts
export type BookSentenceSource = 'picked' | 'auto';
export interface OwnBookSentence {
  mode: 'own';
  entryId: string | null;
  source: BookSentenceSource | null;
  friendFallback: 'other' | 'none' | null;
}
export interface FriendBookSentence { mode: 'friend'; entryId: string | null }
export type BookSentence = OwnBookSentence | FriendBookSentence;

// model.ts
export interface SlipCandidate { id: string; quote: string | null; note: string | null }
/** 간지에 놓을 기록: entryId의 기록(문장이 있을 때), 아니면 newest[0], 목록이 비면 null */
export function slipEntry<T extends SlipCandidate>(newest: T[], entryId: string | null | undefined): T | null;
export function bookFallbackNotice(fallback: 'other' | 'none' | null): string | null;
/** 고르기 상태의 지금 문장 옆 글: '내가 고른 문장' | '자동으로 놓인 문장' | null */
export function sourceLabel(source: BookSentenceSource | null): string | null;

// server.ts — 곁다리다. 불러오지 못하면 오류 코드만 로그에 남기고 null.
export async function fetchBookSentence(userBookId: string): Promise<BookSentence | null>;

// client.ts — PUT /api/book-sentences. 실패하면 throw(SessionExpiredError는 그대로 던진다).
export async function saveBookSentence(userBookId: string, entryId: string | null): Promise<OwnBookSentence>;
```

  - `PUT /api/book-sentences` 본문 `{ userBookId: uuid, entryId: uuid | null }` → `200 { sentence: OwnBookSentence }`. 미로그인 401(`unauthorized(sentenceHeaders)`), 잘못된 값 400, RPC 실패는 `rpcFailure(error, '문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.')`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```ts
// model.test.ts
const a = { id: 'a', quote: '가', note: null };
const b = { id: 'b', quote: null, note: '생각' };
const c = { id: 'c', quote: '다', note: null };
it('정해진 기록이 목록에 있으면 그 기록', () => expect(slipEntry([b, a, c], 'c')).toBe(c));
it('정해진 기록이 목록에 없으면 최근 기록', () => expect(slipEntry([b, a], 'zzz')).toBe(b));
it('정해진 기록에 문장이 없으면 최근 기록', () => expect(slipEntry([a, b], 'b')).toBe(a));
it('정해진 것이 없으면 최근 기록', () => expect(slipEntry([b, a], null)).toBe(b));
it('기록이 없으면 null', () => expect(slipEntry([], 'a')).toBeNull());
it('공개 안내', () => {
  expect(bookFallbackNotice('other')).toBe('나만 보여요 · 친구에게는 다른 문장이 보여요');
  expect(bookFallbackNotice('none')).toBe('나만 보여요');
  expect(bookFallbackNotice(null)).toBeNull();
});
it('정해진 방식', () => {
  expect(sourceLabel('picked')).toBe('내가 고른 문장');
  expect(sourceLabel('auto')).toBe('자동으로 놓인 문장');
  expect(sourceLabel(null)).toBeNull();
});
```

`server.test.ts`: RPC가 `mode: 'own'`·`'friend'` 응답이면 그대로, `mode: 'none'`·오류면 null(`lib/monthly-sentence/__tests__/server.test.ts`의 목 방식).
`route.test.ts`: 401, `userBookId`가 uuid가 아니면 400, `entryId`가 `undefined`·숫자면 400, `entryId: null`이면 RPC에 `p_entry_id: null`, 성공 시 `{ sentence }`, RPC 오류 시 실패 응답(`app/api/monthly-sentences/__tests__/route.test.ts`의 목 방식).

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run lib/book-sentence app/api/book-sentences`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다**

Run: `npx vitest run lib/book-sentence app/api/book-sentences`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/book-sentence app/api/book-sentences
git commit -m "feat: 이 책의 문장을 읽고 바꾸는 길을 연다"
```

---

### Task 3: 책 상세의 표지 위 간지 — 내 책과 친구의 책

**Files:**
- Modify: `app/(app)/books/[book_id]/(detail)/page.tsx`, `app/(app)/social/u/[nicknameAndTag]/books/[bookId]/page.tsx`
- Modify: `components/books/BookDetailContent.tsx` (`latest`를 쓰는 간지 부분, 지금 115·146~158행 근처)
- Test: `components/books/__tests__/book-detail-sentence.test.ts` (새 파일. 같은 폴더의 기존 `BookDetailContent` 테스트가 있으면 그 목 구성을 따른다)

**Interfaces:**
- Consumes: `fetchBookSentence`, `slipEntry`, `BookSentence` (Task 2)
- Produces: `BookDetailContent`의 새 prop `sentence?: BookSentence | null`. 안에서 `const [bookSentence, setBookSentence] = useState(sentence ?? null)`로 들고(서버 props가 바뀌면 `entries`와 같은 방식으로 따라간다), Task 5가 `setBookSentence`를 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

기록 셋(최근 것이 `2026-11-20`의 `문장 최근`, 그 앞이 `2026-10-02 · 91쪽`의 `문장 고른 것`)으로 `BookDetailContent`를 그린다.

- `sentence={{ mode: 'own', entryId: <고른 것>, source: 'picked', friendFallback: null }}`이면 간지에 `문장 고른 것`과 `10월 2일`·`91쪽`이 보이고 `문장 최근`의 날짜는 간지에 없다.
- `sentence`가 없거나 `null`이면 지금처럼 `문장 최근`이 보인다.
- `sentence.entryId`가 목록에 없는 id면 `문장 최근`이 보인다.
- `isFriend`, `sentence={{ mode: 'friend', entryId: <고른 것> }}`이면 `문장 고른 것`이 보인다.
- 문장이 하나도 없고 생각만 있는 책은 최근 생각이 보인다.

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run components/books/__tests__/book-detail-sentence.test.ts`
Expected: FAIL (간지에 `문장 최근`이 보임)

- [ ] **Step 3: 구현한다**

`BookStack`에 넘기는 `quote`와 `metaEnd`를 `slipEntry(newest.map(d => d.entry), bookSentence?.entryId)`의 기록으로 바꾼다(`quote ?? note`, 날짜·쪽수도 그 기록의 것). `metaStart`(`earliest`)와 `kicker`는 그대로다. 두 페이지는 `fetchBookSentence(userBook.id)`를 다른 조회와 `Promise.all`로 함께 부르고 `sentence`로 넘긴다. 친구 페이지는 `book.id`가 `user_books.id`다.

- [ ] **Step 4: 통과를 확인한다**

Run: `npx vitest run components/books`
Expected: PASS (기존 책 테스트 포함)

- [ ] **Step 5: Commit**

```bash
git add "app/(app)/books/[book_id]/(detail)/page.tsx" "app/(app)/social/u/[nicknameAndTag]/books/[bookId]/page.tsx" components/books
git commit -m "feat: 책의 표지 위 간지에 이 책의 문장을 놓는다"
```

---

### Task 4: 기록 한 장의 메뉴에서 고르기

**Files:**
- Create: `components/book-sentence/EntryBookSentenceAction.tsx`
- Modify: `lib/entries/fetchEntryDetail.ts` (지금 56~66행의 `monthly_sentence_picks`·`featured_entry_id` 조회 옆), `types/entry.ts` (`isCoverQuote` 옆에 `isBookSentence?: boolean`), `components/entry/EntryDetailContent.tsx` (지금 176~191행의 `EntrySentenceAction`·`EntryCoverAction` 사이), 기록 상세 페이지에서 `isCoverQuote`를 넘기는 곳
- Test: `components/book-sentence/__tests__/entry-book-sentence-action.test.ts`, `lib/entries/__tests__/fetchEntryDetail.test.ts`(기존 파일에 추가)

**Interfaces:**
- Consumes: `saveBookSentence`, `bookFallbackNotice` (Task 2)
- Produces:

```ts
export default function EntryBookSentenceAction(props: {
  entryId: string;
  userBookId: string;
  quote: string | null;
  picked: boolean;
  onStart: () => void;            // 메뉴를 먼저 닫는다
  onChange: (picked: boolean) => void;
  className?: string;
}): JSX.Element | null;            // 문장이 없는 기록이면 null
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`components/monthly-sentence/__tests__/entry-sentence-action.test.ts`의 목 구성(`apiFetch`, `sonner`, `next/navigation`)을 따른다.

- `quote`가 `null`·공백뿐이면 아무것도 그리지 않는다.
- `picked: false`면 버튼 글이 `이 책의 문장으로`, `true`면 `이 책의 문장에서 내리기`.
- 누르면 `onStart`가 먼저 불리고 `PUT /api/book-sentences`에 `{ userBookId: 'ub1', entryId: 'e1' }`(내릴 때는 `entryId: null`)이 간다.
- 성공(고름): `onChange(true)`, 토스트 `이 책의 문장으로 골랐어요`. 응답의 `friendFallback`이 `'other'`면 설명에 `나만 보여요 · 친구에게는 다른 문장이 보여요`, `'none'`이면 `나만 보여요`, null이면 설명 없음. `router.refresh()`가 불린다.
- 성공(내림): `onChange(false)`, 토스트 `이 책의 문장에서 내렸어요`.
- 실패 응답: `onChange`가 불리지 않고 오류 토스트 `문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.`
- 저장 중 한 번 더 눌러도 요청은 한 번이다.
- `SessionExpiredError`면 오류 토스트를 띄우지 않는다.

`fetchEntryDetail.test.ts`: `book_sentence_picks`에 `(user_book_id, entry_id)`가 이 기록이면 `isBookSentence: true`, 다른 기록이거나 문장이 없으면 `false`, 조회 오류면 `false`.

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run components/book-sentence lib/entries/__tests__/fetchEntryDetail.test.ts`
Expected: FAIL

- [ ] **Step 3: 구현한다**

`EntrySentenceAction`의 구조(busy ref, `onStart` 먼저, 토스트, `router.refresh()`)를 따른다. 아이콘은 `lucide-react`의 `BookMarked`. `fetchEntryDetail`은 `supabase.from('book_sentence_picks').select('entry_id').eq('user_book_id', data.user_book_id).maybeSingle()`을 기존 `Promise.all`에 더한다. `EntryDetailContent`는 `isBookSentence` prop을 state로 들고, 메뉴의 `이달의 문장으로` 바로 아래에 줄을 둔다(셋이 나란히: 이달의 문장 · 이 책의 문장 · 표지 문장). 친구의 기록에는 메뉴 자체가 없다.

- [ ] **Step 4: 통과를 확인한다**

Run: `npx vitest run components/book-sentence components/entry lib/entries`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/book-sentence components/entry lib/entries types/entry.ts "app/(app)/entry"
git commit -m "feat: 기록 한 장의 메뉴에서 이 책의 문장으로 고른다"
```

---

### Task 5: 책 메뉴에서 고르기 — 원고 흐름의 고르기 상태

**Files:**
- Create: `components/book-sentence/BookSentencePicker.tsx`
- Modify: `components/books/BookActionsMenu.tsx` (새 prop과 메뉴 줄), `components/books/BookDetailContent.tsx` (`manuscript`, `BookActionsMenu` 호출부)
- Test: `components/book-sentence/__tests__/book-sentence-picker.test.ts`, `components/books/__tests__/book-detail-sentence.test.ts`(Task 3 파일에 추가)

**Interfaces:**
- Consumes: `saveBookSentence`, `bookFallbackNotice`, `sourceLabel`, `OwnBookSentence` (Task 2). `bookSentence`/`setBookSentence` (Task 3). `pageLabel`, `shortDate` (`components/books/bookFormat`).
- Produces:

```ts
// BookActionsMenu: 넘기면 메뉴에 '이 책의 문장 고르기' 줄이 생긴다. 누르면 메뉴를 닫고 부른다.
onPickSentence?: () => void;

// BookSentencePicker
export interface PickerEntry {
  id: string; date: string; fromPage: number | null; toPage: number | null;
  quote: string | null; note: string | null; isPrivate: boolean;
}
export default function BookSentencePicker(props: {
  entries: PickerEntry[];             // 화면의 정렬 순서 그대로
  current: OwnBookSentence | null;
  busy: boolean;
  onPick: (entryId: string) => void;
  onAuto: () => void;
  onCancel: () => void;
}): JSX.Element;
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`book-sentence-picker.test.ts`:

- 안내 `이 책의 문장을 골라 주세요`와 `취소` 버튼이 보인다.
- 문장이 있는 기록만 `role="radio"`이고, 하나의 `role="radiogroup"`(이름 `이 책의 문장`) 안에 있다. 생각만 있는 기록은 radio가 아니고 흐리게(`text-ink-faint`) 보인다.
- `current.entryId`의 radio가 `aria-checked="true"`이고, 그 옆에 `source: 'picked'`면 `내가 고른 문장`, `'auto'`면 `자동으로 놓인 문장`이 보인다.
- 비공개 문장의 radio에는 `나만 보기`가 붙는다.
- radio를 누르면 `onPick(id)`. 이미 고른(`picked`) 문장을 눌러도 `onPick`이 불린다(자동으로 놓인 문장을 고른 문장으로 굳힐 수 있어야 한다).
- `자동으로 두기`는 `current.source === 'picked'`일 때만 보이고 누르면 `onAuto`.
- Esc를 누르면 `onCancel`. `busy`면 radio와 버튼이 `disabled`이고 Esc도 무시한다.
- 위·아래 화살표로 radio 사이를 옮긴다(문장 없는 기록은 건너뛴다).

`book-detail-sentence.test.ts`에 추가:

- 문장이 1개인 책의 메뉴에는 `이 책의 문장 고르기`가 없고, 2개 이상이면 있다. 친구의 책에는 없다.
- 메뉴 줄을 누르면 원고 자리에 picker가 보이고 `EntryCard`의 좋아요·댓글·고치기 버튼은 보이지 않는다. 정렬 버튼은 남아 있다.
- 문장을 누르면 `saveBookSentence(userBookId, id)`가 불리고, 성공하면 picker가 사라지며 간지가 그 문장으로 바뀌고 토스트 `이 책의 문장으로 골랐어요`(공개 안내 설명 포함)가 뜬다. `router.refresh()`가 불린다.
- 저장이 실패하면 picker가 남아 있고 오류 토스트가 뜨며, 다시 누르면 다시 요청한다.
- 저장 중 다른 문장을 눌러도 요청은 한 번이다.
- `자동으로 두기` 성공 시 토스트 `자동으로 두었어요`.
- `취소`와 Esc는 요청 없이 picker를 닫는다.

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run components/book-sentence components/books/__tests__/book-detail-sentence.test.ts`
Expected: FAIL

- [ ] **Step 3: 구현한다**

- `BookDetailContent`에 `const [picking, setPicking] = useState(false)`와 저장용 `useActionLock`을 둔다. `manuscript(desktop)`는 `picking`이면 `sorted.map(EntryCard)` 대신 `BookSentencePicker`를 그린다(제목 줄과 정렬 버튼은 그대로, `처음 남긴 기록이에요`는 숨긴다).
- `BookActionsMenu`에는 `quoteCount >= 2`일 때만 `onPickSentence={() => setPicking(true)}`를 넘긴다. 메뉴 줄은 `발췌집 펼치기`·`책갈피` 줄 아래, `완독 취소` 위에 두고 아이콘은 `BookMarked`다. 완독하지 않은 책에도 보인다.
- 한 줄의 모양은 원고 흐름과 같은 문법이다: 왼쪽 마진에 날짜·쪽수, 오른쪽에 부리 서체 문장(길면 `ClampedText`), 줄 사이 헤어라인, 선택 표시는 `text-accent`의 작은 동그라미. 터치 높이는 48px 이상. 안내 줄과 `자동으로 두기`의 정확한 자리는 구현자가 정한다.
- 원고는 모바일 장과 데스크톱 칸에 두 번 그려진다(하나는 CSS로 숨김). 고르기를 열면 **보이는 쪽**(`offsetParent !== null`)의 안내 줄로 `scrollIntoView({ block: 'start' })`하고 선택된 radio(없으면 첫 radio)에 초점을 준다. 닫히면 초점을 책 메뉴 버튼(`aria-label="책 메뉴"`)으로 돌린다. `prefers-reduced-motion`이면 `behavior: 'auto'`.
- 고르기 중에는 기록 고치기 시트를 열 수 없다(카드가 없으므로 자연히 막힌다).

- [ ] **Step 4: 통과를 확인한다**

Run: `npx vitest run components/book-sentence components/books`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/book-sentence components/books
git commit -m "feat: 책 메뉴에서 원고를 그대로 두고 이 책의 문장을 고른다"
```

---

### Task 6: 책별 발췌집의 표제지와 내보내기 표지

**Files:**
- Modify: `lib/books/fetchBookExcerpts.ts` (`BookExcerptsData`에 `userBookId: string`), `app/(app)/books/[book_id]/excerpts/page.tsx`, `components/books/ExcerptReader.tsx` (표제지, 지금 66~105행), `components/books/ExportExcerptsButton.tsx`, `components/books/ExcerptBooklet.tsx` (표지 액자, 지금 35~49행)
- Test: `components/books/__tests__/excerpt-cover-sentence.test.ts`

설계 2.3은 표지를 `ExcerptBooklet`으로 적었지만, 독자가 화면에서 보는 표지는 `ExcerptReader`의 표제지이고 `ExcerptBooklet`은 이미지로 내보낼 때의 조판이다. 둘 다에 놓는다. Task 7에서 설계 문서의 그 줄을 고친다.

**Interfaces:**
- Consumes: `fetchBookSentence` (Task 2)
- Produces: `ExcerptReader`·`ExportExcerptsButton`·`ExcerptBooklet`의 새 prop `coverQuote?: string | null`. 페이지는 `fetchBookSentence(data.userBookId)`의 `entryId`로 `quotes`에서 문장을 찾아 넘긴다(없으면 null).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

- `ExcerptReader`에 `coverQuote="표지에 놓일 문장"`을 주면 표제지(지은이와 `spanSentence` 줄 사이)에 그 문장이 `blockquote`로 한 번 보인다.
- `coverQuote`가 없거나 null이면 표제지에 `blockquote`가 없고 지금 모양 그대로다.
- `ExcerptBooklet`에 `coverQuote`를 주면 표지 액자 안에 보이고, `monthly`를 함께 주면 그리지 않는다.
- 500자 문장을 줘도 표제지에서 줄 수가 제한된다(`LineClamp`가 쓰인다).

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run components/books/__tests__/excerpt-cover-sentence.test.ts`
Expected: FAIL

- [ ] **Step 3: 구현한다**

표제지의 문장은 `font-serif text-ink`, 크기는 `quoteTier`로 단계를 나누되 제목(30px)보다 작게 한다. 화면에서는 `LineClamp`로 6줄 안에서 접는다. `ExcerptBooklet`은 이미지에 찍히므로 글자 크기를 고정값으로 두고(같은 파일의 `MonthlyBooks` 주석 참고) 지은이와 읽은 기간 사이에 놓는다. 페이지는 `fetchBookExcerpts`와 `fetchBookSentence`를 차례로 부른다(`userBookId`가 먼저 필요하다).

- [ ] **Step 4: 통과를 확인한다**

Run: `npx vitest run components/books`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/books "app/(app)/books/[book_id]/excerpts/page.tsx" components/books
git commit -m "feat: 발췌집 표지에 이 책의 문장을 놓는다"
```

---

### Task 7: 설정 문구, 문서, 전체 검사

**Files:**
- Modify: `components/settings/DiarySettings.tsx` (지금 29~35행), `components/settings/SettingsScreen.tsx` 머리 주석, 해당 테스트의 기대 문구
- Modify: `AGENTS.md`(제품 철학의 "다시 만난다" 줄, 코드 탐색 절), `docs/ui-guidelines.md`, `docs/operations/privacy-release.md`, `docs/superpowers/specs/2026-11-13-monthly-sentence-design.md` 2.3, `docs/superpowers/specs/2026-11-29-book-sentence-closing-yearly-design.md` 2.3

**Interfaces:**
- Consumes: 없음
- Produces: 없음

- [ ] **Step 1: 설정 문구 테스트를 고친다**

`DiarySettings`의 안내가 `달마다 한 문장과 이 책의 문장을 직접 고르지 않으면 이 기준으로 문장이 놓여요.`, radiogroup 이름이 `고르지 않은 달과 책을 채우는 기준`인지 단언한다(기존 설정 테스트의 옛 문구 기대를 바꾼다).

- [ ] **Step 2: 실패를 확인하고, 문구를 고치고, 통과를 확인한다**

Run: `npx vitest run components/settings`
Expected: 고치기 전 FAIL, 고친 뒤 PASS

- [ ] **Step 3: 문서를 고친다**

- `AGENTS.md`: 회고 목록에 "책마다 놓이는 한 문장"을 더하고, 코드 탐색 절에 `components/book-sentence/`, `lib/book-sentence/`, `app/api/book-sentences/`를 한 줄로 적는다.
- `privacy-release.md`: 이 책의 문장의 친구 열람 규칙(공개 기록 안에서 다시 정함, 고른 사실과 `source`는 친구 응답에 없음, 테이블은 본인 읽기 전용)과 Task 1 계약이 확인한 항목을 적는다. 두 계정 실화면 확인은 아직이면 미검증으로 적는다.
- `docs/ui-guidelines.md`: 화면 안에서 고르기(목록을 시트에 다시 띄우지 않고 그 자리에서 고르기 상태로 바꾸는 문법)를 선택 UX 절에 짧게 적는다. 안내 줄, 지금 선택 표시, 취소·Esc, 끝난 뒤 초점 복귀.
- 달마다 한 문장 설계 2.3: "이 기준은 이 책의 문장에도 쓴다(2026-11-29 설계)" 한 줄.
- 이번 설계 2.3: 책별 발췌집 표지를 "`ExcerptReader`의 표제지와 `ExcerptBooklet`의 내보내기 표지"로 고친다.

- [ ] **Step 4: 전체 검사를 돌린다**

Run: `npm test && npm run lint && npx tsc --noEmit && npm run test:db && npm run build`
Expected: 모두 통과. `tsc`가 옛 `.next` 타입 때문에 실패하면 `.next`를 지우고 다시 돌린다.

- [ ] **Step 5: Commit**

```bash
git add components/settings AGENTS.md docs
git commit -m "docs: 자동 기준이 책의 문장에도 쓰인다고 알리고 공개 범위를 적는다"
```

---

### Task 8: 실제 화면 확인과 Draft PR

**Files:**
- 임시 미리보기 경로만 만들고 커밋하지 않는다(예: `app/zz-preview-book-sentence/`). 끝나면 지우고 `git status`가 깨끗한지 확인한다.

**Interfaces:**
- Consumes: Task 3~6의 화면
- Produces: Draft PR

- [ ] **Step 1: 미리보기 서버를 띄운다**

`docs/operations/preview-server.md`의 순서를 따른다(분리된 백그라운드 프로세스, PID·로그·포트 확인, HTTP 응답 확인). 개발 DB가 없으므로 고정 자료로 `BookDetailContent`·`ExcerptReader`·`EntryDetailContent`를 그리는 임시 경로를 쓰고, `/api/book-sentences`는 Playwright의 `page.route`로 성공·실패 응답을 흉내 낸다.

- [ ] **Step 2: Playwright로 확인하고 결과를 적어 둔다**

폭 375·430·1280, 라이트·다크 각각에서:

- 간지: 고른 문장, 자동 문장, 문장 없는 책(최근 생각), 긴 문장(300자).
- 고르기: 메뉴 → 고르기 상태로 들어가 안내 줄이 보이는 위치까지 넘어가는지, 문장을 누르면 닫히고 간지가 바뀌는지, 실패 응답에서 남아 있는지, `자동으로 두기`, `취소`.
- 키보드만으로: 메뉴 열기 → 고르기 → 화살표 이동 → Enter/Space로 고르기 → 초점이 책 메뉴 버튼으로 돌아오는지. Esc 취소.
- 발췌집 표제지: 문장 있음·없음, 긴 문장. 이미지 내보내기 미리보기의 표지.
- 기록 메뉴: 세 줄(이달의 문장·이 책의 문장·표지 문장)이 나란한지.
- 가로 넘침이 없는지(`document.documentElement.scrollWidth <= clientWidth`).

Expected: 위 항목이 모두 기대대로다. 어긋난 것은 고치고 해당 Task의 테스트에 더한 뒤 다시 본다.

- [ ] **Step 3: 미리보기를 정리한다**

임시 경로를 지우고, PID와 실행 명령을 대조해 이 작업의 서버만 끈다. `git status --short`가 비어 있어야 한다.

- [ ] **Step 4: push하고 Draft PR을 연다**

제목은 행동의 언어로 쓴다(예: `feat: 책마다 한 문장이 놓이고, 독자가 직접 고를 수 있다`). 본문은 `AGENTS.md`의 세 구획(무엇이 달라지나요 / 어떻게 바꾸었나요 / 확인한 내용)을 따르고 다음을 반드시 적는다.

- 자동 기준이 좋아요·생각인 독자는 책 상세의 간지가 더 이상 "최근 기록"이 아니게 된다(의도한 변화).
- 프로덕션 마이그레이션 `20261129090000_book_sentences.sql`은 **아직 적용하지 않았다.** 새 객체만 더하므로 코드보다 먼저 적용해도 안전하다.
- 확인한 것(계약 테스트, 단위·컴포넌트 테스트, 에뮬레이션 화면)과 미검증(두 계정 실화면, iOS 설치형 PWA 실기기)을 구분한다.

- [ ] **Step 5: Notion 이슈를 갱신한다**

[이 책의 문장과 완독 리뷰](https://app.notion.com/p/426eedeede8681c19b73d4f5aea99925) 이슈의 상태를 `In Review`로, PR 칸에 링크를 적고, 본문에 "이 책의 문장은 이 PR, 덮으며는 다음 PR"이라고 남긴다. claude.ai Notion 커넥터를 쓴다.
