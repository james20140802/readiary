import { unauthorized } from '@/lib/api/auth';
// /app/api/friends/accept/route.ts
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { notifyFriendEvent, retractFriendRequestNotification } from '@/lib/notifications/notify';
import { NextResponse } from 'next/server';
import { trackServer } from '@/lib/analytics/server';

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { friendId } = await req.json();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const myId = user?.id;
  if (!myId) return unauthorized();

  const { data, error } = await supabase
    .from('friends')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('user_id', friendId)
    .eq('friend_id', myId)
    .eq('status', 'pending')
    .select();

  if (!error && !data?.length) {
    return NextResponse.json(
      { error: 'No matching pending friend request found' },
      { status: 409 }
    );
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 수락했으니 내게 온 friend_request 알림을 지우고, 상대에게 수락 알림을 새로 보낸다
  await retractFriendRequestNotification(supabase, friendId);
  await notifyFriendEvent(supabase, friendId, 'friend_accept');

  // 수락한 사람과 요청한 사람 모두에게 친구가 생겼다. 각자 끄기 여부를 따로 본다.
  const friendshipId = data[0].id;
  for (const who of [myId, friendId as string]) {
    trackServer(who, { name: 'friend_added' }, { dedupeKey: `friend:${friendshipId}:${who}` });
  }

  return NextResponse.json({ success: true });
}
