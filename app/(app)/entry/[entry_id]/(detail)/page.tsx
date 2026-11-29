import { getServerUser } from '@/lib/supabase/getServerUser';
import EntryDetailContent from '@/components/entry/EntryDetailContent';
import { fetchEntryDetail } from '@/lib/entries/fetchEntryDetail';
import { notFound } from 'next/navigation';

export default async function EntryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ entry_id: string }>;
  searchParams: Promise<{ reflect?: string }>;
}) {
  const {
    data: { user },
  } = await getServerUser();

  if (!user) return null;

  const entryId = (await params).entry_id;
  if (!entryId) return notFound();

  const detail = await fetchEntryDetail(entryId);

  if (!detail) {
    return notFound();
  }

  return (
    <EntryDetailContent
      entry={detail.entry}
      book={detail.entry.book}
      initialLiked={detail.initialLiked}
      initialLikeCount={detail.initialLikeCount}
      initialCommentCount={detail.initialCommentCount}
      currentUserId={user.id}
      isMonthlySentence={detail.isMonthlySentence}
      isCoverQuote={detail.isCoverQuote}
      isBookSentence={detail.isBookSentence}
      userBookId={detail.userBookId}
      openComposer={(await searchParams).reflect === '1'}
    />
  );
}
