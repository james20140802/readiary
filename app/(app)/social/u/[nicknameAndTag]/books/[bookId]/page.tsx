import { getServerUser } from '@/lib/supabase/getServerUser';
import { fetchFriendBookEntries } from '@/lib/friends/fetchFriendBookEntries';
import { notFound } from 'next/navigation';
import { isFriendWith } from '@/lib/friends/isFriendWith';
import { parseNicknameAndTagSlug } from '@/lib/social/invite';
import FriendProfileHeader from '@/components/social/FriendProfileHeader';
import { fetchBookClosing } from '@/lib/book-closing/server';
import { fetchBookSentence } from '@/lib/book-sentence/server';
import BookDetailContent from '@/components/books/BookDetailContent';

interface FriendBookDetailPageProps {
  params: Promise<{
    nicknameAndTag: string;
    bookId: string;
  }>;
}

export default async function FriendBookDetailPage({ params }: FriendBookDetailPageProps) {
  const {
    data: { user },
  } = await getServerUser();

  if (!user) return null;

  const { nicknameAndTag, bookId } = await params;
  const parsed = parseNicknameAndTagSlug(nicknameAndTag);
  if (!parsed) return notFound();
  const { nickname, tag } = parsed;

  const isFriend = await isFriendWith({ nickname, tag });

  if (!isFriend) {
    return notFound();
  }

  const data = await fetchFriendBookEntries({ nickname, tag, bookId });

  if (!data) {
    return notFound();
  }

  const { profile, book, entries } = data;
  // book.id는 친구의 user_books.id다 — 친구에게 보이는 문장만 돌아온다
  // 덮으며도 곁다리 — 읽지 못해도 책은 열린다(친구에게 보이는 글만 돌아온다)
  const [sentence, closing] = await Promise.all([
    fetchBookSentence(book.id),
    fetchBookClosing(book.id),
  ]);

  return (
    <>
      <FriendProfileHeader profile={profile} title={book.books.title} />
      <div className="mt-6">
        <BookDetailContent
          userBook={book}
          userId={user.id}
          entries={entries}
          friendProfile={profile}
          isFriend
          sentence={sentence}
          closing={closing}
        />
      </div>
    </>
  );
}
