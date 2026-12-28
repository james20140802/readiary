import { invalidBody, readJsonObject } from '@/lib/api/body';
import { serverError } from '@/lib/api/errors';
import { unauthorized } from '@/lib/api/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function DELETE(req: Request) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const myId = user?.id;
  if (!myId) return unauthorized();

  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const { friendUserId } = body; // 요청 보낸 사람의 user_id

  const { data, error } = await supabase
    .from('friends')
    .delete()
    .eq('user_id', friendUserId)
    .eq('friend_id', myId)
    .eq('status', 'pending')
    .select('id');

  if (error) return serverError('friends/decline', error);

  if (!data?.length)
    return NextResponse.json(
      { error: 'No matching pending friend request found' },
      { status: 409 }
    );

  // 내게 온 friend_request 알림은 friends 행에 매달려 있어 행 삭제와 함께 DB에서 사라진다

  return NextResponse.json({ success: true });
}
