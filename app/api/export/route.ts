import { NextResponse } from 'next/server';
import { trackServer } from '@/lib/analytics/server';
import { unauthorized } from '@/lib/api/auth';
import {
  allMarkdown,
  bookMarkdown,
  exportableEntries,
  exportFileName,
  monthMarkdown,
  type ExportBook,
} from '@/lib/export/recordMarkdown';
import { exportHeaders, loadAllExport, loadBookExport, loadMonthExport } from '@/lib/export/server';
import { getReflectionFeature } from '@/lib/features/entry-reflections';
import { uuidPattern } from '@/lib/reflections/types';
import { getServerUser } from '@/lib/supabase/getServerUser';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 200을 돌려주는 내보내기만 센다. 같은 분의 같은 범위는 한 번으로 본다. */
const trackExport = (userId: string, scope: 'all' | 'book' | 'month') =>
  trackServer(
    userId,
    { name: 'records_exported', scope },
    { dedupeKey: `export:${userId}:${scope}:${Math.floor(Date.now() / 60000)}` }
  );

/** 꺼낸 글에 실린 덮으며 — 기록 없이 덮으며만 있어도 빈 결과가 아니다 */
const hasClosing = (book: ExportBook) => !!book.closing?.body.trim();

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers: exportHeaders });

/** 여러 책을 묶은 내보내기의 응답 */
const booksReply = (markdown: string, fileName: string, books: ExportBook[]) =>
  NextResponse.json(
    {
      markdown,
      fileName,
      entryCount: books.reduce((sum, b) => sum + exportableEntries(b.entries).length, 0),
      closingCount: books.filter(hasClosing).length,
    },
    { headers: exportHeaders }
  );

/** 내 기록을 마크다운으로 — ?book=<user_book_id>, ?month=YYYY-MM 또는 ?scope=all 중 하나 */
export async function GET(request: Request) {
  const {
    data: { user },
    error: authError,
  } = await getServerUser();
  if (authError || !user) return unauthorized(exportHeaders);

  const params = new URL(request.url).searchParams;
  const bookId = params.get('book');
  const month = params.get('month');
  const scope = params.get('scope');
  const valid =
    scope !== null
      ? scope === 'all' && !bookId && !month
      : bookId
        ? uuidPattern.test(bookId) && !month
        : !!month && monthPattern.test(month);
  if (!valid) return fail('꺼낼 범위를 확인해 주세요.', 400);

  try {
    const supabase = await createSupabaseServerClient();
    const { enabled: includeReflections } = await getReflectionFeature();
    if (bookId) {
      const book = await loadBookExport(supabase, user.id, bookId, includeReflections);
      if (!book) return fail('책을 찾을 수 없어요.', 404);
      trackExport(user.id, 'book');
      return NextResponse.json(
        {
          markdown: bookMarkdown(book),
          fileName: exportFileName(book.title),
          entryCount: exportableEntries(book.entries).length,
          closingCount: hasClosing(book) ? 1 : 0,
        },
        { headers: exportHeaders }
      );
    }
    if (scope === 'all') {
      const books = await loadAllExport(supabase, user.id, includeReflections);
      trackExport(user.id, 'all');
      return booksReply(allMarkdown(books), exportFileName('모든 기록'), books);
    }
    const books = await loadMonthExport(supabase, user.id, month!, includeReflections);
    trackExport(user.id, 'month');
    return booksReply(monthMarkdown(month!, books), exportFileName(month!), books);
  } catch (error) {
    console.error('Record export failed:', (error as { code?: string })?.code ?? error);
    return fail('기록을 불러오지 못했어요.', 500);
  }
}
