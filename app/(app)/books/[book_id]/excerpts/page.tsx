import { redirect, notFound } from 'next/navigation';

import { fetchBookExcerpts } from '@/lib/books/fetchBookExcerpts';
import { fetchBookSentence } from '@/lib/book-sentence/server';
import { fetchBookClosing } from '@/lib/book-closing/server';
import { isOwnPrivate, shownClosing } from '@/lib/book-closing/model';
import { hasEntryContent } from '@/lib/entries/validation';
import ExcerptReader from '@/components/books/ExcerptReader';

interface Props {
  params: Promise<{
    book_id: string;
  }>;
}

export default async function BookExcerptsPage({ params }: Props) {
  const book_id = (await params).book_id;

  const data = await fetchBookExcerpts(book_id);

  if (!data) return notFound();

  if (!data.isFinished) {
    redirect(`/books/${book_id}`);
  }

  // 쿼리가 date asc, created_at asc로 정렬해 오므로 추가 정렬이 필요 없다.
  const quotes = data.entries
    .filter((e) => hasEntryContent(e.quote, null))
    .map((e) => ({
      id: e.id,
      date: e.date,
      quote: e.quote as string,
    }));

  // 이 책의 문장·덮으며는 곁다리 — 읽지 못하면(null) 그대로 둔다
  const [sentence, closingResult] = await Promise.all([
    fetchBookSentence(data.userBookId),
    fetchBookClosing(data.userBookId),
  ]);
  const coverQuote = sentence?.entryId
    ? (quotes.find((q) => q.id === sentence.entryId)?.quote ?? null)
    : null;

  const entryDates = data.entries.map((e) => e.date);
  // 발췌집은 내 책에서만 열린다 — 나만 보기 글이면 날짜 곁에 적는다
  const closingText = shownClosing(closingResult, true);

  return (
    <ExcerptReader
      bookTitle={data.bookTitle}
      author={data.author}
      quotes={quotes}
      entryDates={entryDates}
      bookId={book_id}
      coverQuote={coverQuote}
      closing={closingText && { ...closingText, isPrivate: isOwnPrivate(closingResult) }}
    />
  );
}
