import { notFound, redirect } from 'next/navigation';
import ExcerptExportFlow from '@/components/excerpt-export/ExcerptExportFlow';
import { fetchBookSentence } from '@/lib/book-sentence/server';
import { fetchBookExcerpts } from '@/lib/books/fetchBookExcerpts';
import { hasEntryContent } from '@/lib/entries/validation';

interface Props {
  params: Promise<{ book_id: string }>;
}

/** 완독한 책의 발췌집을 이미지로 내보낸다. 옮겨 적은 문장이 없으면 발췌집으로 돌려보낸다. */
export default async function BookExcerptsExportPage({ params }: Props) {
  const { book_id } = await params;

  const data = await fetchBookExcerpts(book_id);
  if (!data) notFound();
  if (!data.isFinished) redirect(`/books/${book_id}`);

  const quotes = data.entries
    .filter((e) => hasEntryContent(e.quote, null))
    .map((e) => ({
      id: e.id,
      date: e.date,
      quote: e.quote as string,
      isPrivate: Boolean(e.is_private),
    }));
  if (quotes.length === 0) redirect(`/books/${book_id}/excerpts`);

  // 이 책의 문장은 곁다리 — 읽지 못하면(null) 표지에 싣지 않는다
  const sentence = await fetchBookSentence(data.userBookId);
  const coverQuote = quotes.find((q) => q.id === sentence?.entryId)?.quote ?? null;

  return (
    <ExcerptExportFlow
      backHref={`/books/${book_id}/excerpts`}
      bookTitle={data.bookTitle}
      author={data.author}
      quotes={quotes}
      entryDates={data.entries.map((e) => e.date)}
      coverQuote={coverQuote}
    />
  );
}
