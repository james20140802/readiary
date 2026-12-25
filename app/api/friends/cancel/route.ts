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
  const { friendUserId } = body; // 요청 받은 사람의 user_id

  const { data, error } = await supabase
    .from('friends')
    .delete()
    .eq('user_id', myId)
    .eq('friend_id', friendUserId)
    .eq('status', 'pending')
    .select('id');

  if (error) return serverError('friends/cancel', error);

  if (!data?.length)
    return NextResponse.json(
      { error: 'No matching pending friend request found' },
      { status: 409 }
    );
  return NextResponse.json({ success: true });
}
