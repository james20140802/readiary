import { invalidBody, readJsonObject } from '@/lib/api/body';
import { serverError } from '@/lib/api/errors';
import { unauthorized } from '@/lib/api/auth';
// /app/api/friends/accept/route.ts
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { notifyFriendEvent, retractFriendRequestNotification } from '@/lib/notifications/notify';
import { NextResponse } from 'next/server';
import { trackServer } from '@/lib/analytics/server';

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const myId = user?.id;
  if (!myId) return unauthorized();

  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const { friendId } = body;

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

  if (error) return serverError('friends/accept', error);

  // 수락했으니 내게 온 friend_request 알림을 지우고, 상대에게 수락 알림을 새로 보낸다
  await retractFriendRequestNotification(supabase, friendId);
  await notifyFriendEvent(supabase, friendId, 'friend_accept');

  // 수락한 사람과 요청한 사람 모두에게 친구가 생겼다. 각자 끄기 여부를 따로 본다.
  // 이 요청의 추적 방지 신호는 수락한 사람의 것이라 요청한 사람 쪽에는 적용하지 않는다.
  const friendshipId = data[0].id;
  trackServer(myId, { name: 'friend_added' }, { dedupeKey: `friend:${friendshipId}:${myId}` });
  trackServer(
    friendId as string,
    { name: 'friend_added' },
    { dedupeKey: `friend:${friendshipId}:${friendId}`, requestSignal: false }
  );

  return NextResponse.json({ success: true });
}
