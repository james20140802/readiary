import { getServerUser } from '@/lib/supabase/getServerUser';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { EntryDetailData } from '@/types/entry';
import { Profile } from '@/types/profile';
import { isFriendWith } from './isFriendWith';

export async function fetchFriendEntryDetail(
  nickname: string,
  tag: string,
  entryId: string
): Promise<{ entry: EntryDetailData; profile: Profile } | null> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: userError,
  } = await getServerUser();

  if (!user || userError) return null;
  // 친구 프로필을 찾기
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('nickname', nickname)
    .eq('tag', tag)
    .single();

  if (profileError || !profile) return null;

  // 친구인지 확인
  const isFriend = await isFriendWith({ nickname, tag });

  if (!isFriend) return null;

  const { data, error } = await supabase
    .from('entries')
    .select(
      `
            id,
            note,
            quote,
            from_page,
            to_page,
            date,
            created_at,
            user_book_id,
            is_private,
            user_books (
              user_id,
              book_id,
              books (
                id,
                title,
                author,
                cover_url,
                total_pages,
                isbn
              )
            ),
            likes (
              user_id
            ),
            comments:comments(count)
          `
    )
    .eq('id', entryId)
    .single();

  if (error || !data) return null;
  // 주소의 친구가 쓴 기록만 연다 — 내가 볼 수 있는 다른 친구의 기록 id가 와도 이 친구 이름 아래 보이지 않게 한다
  if (data.user_books.user_id !== profile.id) return null;

  const isLiked = data.likes?.some((like) => like.user_id === user.id) ?? false;
  const likeCount = data.likes?.length ?? 0;

  return {
    entry: {
      entry: {
        id: data.id,
        note: data.note,
        quote: data.quote,
        from_page: data.from_page,
        to_page: data.to_page,
        date: data.date,
        is_private: data.is_private,
        book: data.user_books.books,
        created_at: data.created_at ?? data.date,
      },
      userId: profile.id,
      initialLiked: isLiked,
      initialLikeCount: likeCount,
      initialCommentCount: data.comments[0]?.count ?? 0,
    },
    profile,
  };
}
