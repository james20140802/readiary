import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetchAllRows';
import type { Database } from '@/types/supabase';
import type { ExportBook, ExportClosing, ExportEntry, ExportReflection } from './recordMarkdown';

type Client = SupabaseClient<Database>;

/** 꺼낸 기록은 개인 데이터 — 공유 캐시·브라우저 캐시에 남기지 않는다 */
export const exportHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
};

const ENTRY_COLUMNS = 'id,date,created_at,quote,note,from_page,to_page,user_book_id';

interface EntryRow {
  id: string;
  date: string;
  created_at: string | null;
  quote: string | null;
  note: string | null;
  from_page: number | null;
  to_page: number | null;
  user_book_id: string;
}

interface BookInfo {
  title: string | null;
  author: string | null;
}

const toEntry = (row: EntryRow, reflections: ExportReflection[]): ExportEntry => ({
  id: row.id,
  date: row.date,
  createdAt: row.created_at ?? row.date,
  quote: row.quote,
  note: row.note,
  fromPage: row.from_page,
  toPage: row.to_page,
  reflections,
});

/** 덧붙인 생각 전부 — 화면은 페이지 단위로 읽지만 꺼내기는 한 번에 필요하다. RLS가 읽기 범위를 정한다 */
export async function loadReflections(
  supabase: Client,
  entryIds: string[]
): Promise<Map<string, ExportReflection[]>> {
  const byEntry = new Map<string, ExportReflection[]>();
  for (let i = 0; i < entryIds.length; i += 100) {
    const chunk = entryIds.slice(i, i + 100);
    const { rows, error } = await fetchAllRows((from, to) =>
      supabase
        .from('entry_reflections')
        .select('id,entry_id,body,created_at')
        .in('entry_id', chunk)
        .order('created_at')
        .order('id')
        .range(from, to)
    );
    if (error) throw error;
    for (const row of rows) {
      const list = byEntry.get(row.entry_id) ?? [];
      list.push({ body: row.body, createdAt: row.created_at });
      byEntry.set(row.entry_id, list);
    }
  }
  return byEntry;
}

async function withReflections(
  supabase: Client,
  rows: EntryRow[],
  includeReflections: boolean
): Promise<ExportEntry[]> {
  const reflections = includeReflections
    ? await loadReflections(
        supabase,
        rows.map((r) => r.id)
      )
    : new Map<string, ExportReflection[]>();
  return rows.map((row) => toEntry(row, reflections.get(row.id) ?? []));
}

const toClosing = (row: { body: string; created_at: string }): ExportClosing => ({
  body: row.body,
  createdAt: row.created_at,
});

/** 내 책 한 권. 내 책이 아니거나 없으면 null */
export async function loadBookExport(
  supabase: Client,
  userId: string,
  userBookId: string,
  includeReflections: boolean
): Promise<ExportBook | null> {
  const { data: userBook, error } = await supabase
    .from('user_books')
    .select('id,is_finished,books(title,author)')
    .eq('id', userBookId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!userBook) return null;

  const { rows, error: entriesError } = await fetchAllRows<EntryRow>((from, to) =>
    supabase
      .from('entries')
      .select(ENTRY_COLUMNS)
      .eq('user_book_id', userBookId)
      .order('date')
      .order('created_at')
      .order('id')
      .range(from, to)
  );
  if (entriesError) throw entriesError;

  // 덮으며는 본인 읽기만 열린 테이블 — 나만 보기 글도 내 꺼내기에는 담는다
  const { data: closing, error: closingError } = await supabase
    .from('book_closings')
    .select('body,created_at')
    .eq('user_book_id', userBookId)
    .eq('user_id', userId)
    .maybeSingle();
  if (closingError) throw closingError;

  const book = userBook.books as unknown as BookInfo | null;
  return {
    userBookId,
    title: book?.title ?? '(제목 없음)',
    author: book?.author ?? null,
    isFinished: userBook.is_finished === true,
    entries: await withReflections(supabase, rows, includeReflections),
    closing: closing ? toClosing(closing) : null,
  };
}

/** 'YYYY-MM' → 그달 1일과 다음 달 1일 */
function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { start: `${month}-01`, end: `${next}-01` };
}

interface OwnedClosingRow {
  user_book_id: string;
  body: string;
  created_at: string;
  user_books: { is_finished: boolean | null; books: BookInfo | null };
}

/** 'YYYY-MM-DD' 날짜 범위 → 그 사이 KST 시각 범위 */
const kstRange = (range: { start: string; end: string }) => ({
  start: `${range.start}T00:00:00+09:00`,
  end: `${range.end}T00:00:00+09:00`,
});

/** 내 덮으며 — 범위가 있으면 그 사이(KST)에 처음 남긴 글만 */
async function loadOwnedClosings(
  supabase: Client,
  userId: string,
  range?: { start: string; end: string }
): Promise<OwnedClosingRow[]> {
  const { rows, error } = await fetchAllRows<OwnedClosingRow>((from, to) => {
    let query = supabase
      .from('book_closings')
      .select('user_book_id,body,created_at,user_books!inner(is_finished,books(title,author))')
      .eq('user_id', userId);
    if (range) {
      const kst = kstRange(range);
      query = query.gte('created_at', kst.start).lt('created_at', kst.end);
    }
    return query
      .order('created_at')
      .order('user_book_id')
      .range(from, to) as unknown as PromiseLike<{ data: OwnedClosingRow[] | null; error: null }>;
  });
  if (error) throw error;
  return rows;
}

interface OwnedEntryRow extends EntryRow {
  user_books: { user_id: string; is_finished: boolean | null; books: BookInfo | null };
}

/**
 * 내 기록을 user_book별로 묶는다(묶음 순서는 마크다운 함수가 정한다).
 * 소유자 조건은 user_books 조인으로 건다 — RLS가 친구의 공개 기록도 읽게 하므로 내 것만 남긴다.
 * fetchAllRows로 끝까지 읽어 PostgREST 행 상한에 잘리지 않는다.
 */
async function loadOwnedBooks(
  supabase: Client,
  userId: string,
  includeReflections: boolean,
  range?: { start: string; end: string }
): Promise<ExportBook[]> {
  const { rows, error } = await fetchAllRows<OwnedEntryRow>((from, to) => {
    let query = supabase
      .from('entries')
      .select(`${ENTRY_COLUMNS},user_books!inner(user_id,is_finished,books(title,author))`)
      .eq('user_books.user_id', userId);
    if (range) query = query.gte('date', range.start).lt('date', range.end);
    return query
      .order('date')
      .order('created_at')
      .order('id')
      .range(from, to) as unknown as PromiseLike<{ data: OwnedEntryRow[] | null; error: null }>;
  });
  if (error) throw error;

  const [entries, closings] = await Promise.all([
    withReflections(supabase, rows, includeReflections),
    loadOwnedClosings(supabase, userId, range),
  ]);
  const books = new Map<string, ExportBook>();
  const bookFor = (
    userBookId: string,
    info: { is_finished: boolean | null; books: BookInfo | null }
  ): ExportBook => {
    let book = books.get(userBookId);
    if (!book) {
      book = {
        userBookId,
        title: info.books?.title ?? '(제목 없음)',
        author: info.books?.author ?? null,
        isFinished: info.is_finished === true,
        entries: [],
        closing: null,
      };
      books.set(userBookId, book);
    }
    return book;
  };
  rows.forEach((row, i) => bookFor(row.user_book_id, row.user_books).entries.push(entries[i]));
  // 그 범위에 기록이 없어도 덮으며를 남긴 책은 싣는다
  for (const row of closings) bookFor(row.user_book_id, row.user_books).closing = toClosing(row);
  return [...books.values()];
}

/** 내 한 달 — 기록 날짜가 그달인 기록과 그달(KST)에 남긴 덮으며 */
export function loadMonthExport(
  supabase: Client,
  userId: string,
  month: string,
  includeReflections: boolean
): Promise<ExportBook[]> {
  return loadOwnedBooks(supabase, userId, includeReflections, monthRange(month));
}

/** 내 모든 기록 — 기록이나 덮으며가 있는 모든 책 */
export function loadAllExport(
  supabase: Client,
  userId: string,
  includeReflections: boolean
): Promise<ExportBook[]> {
  return loadOwnedBooks(supabase, userId, includeReflections);
}
