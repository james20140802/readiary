import { NextResponse } from 'next/server';
import { unauthorized } from '@/lib/api/auth';
import { CLOSING_MAX } from '@/lib/book-closing/model';
import {
  badRequest,
  readJsonObject,
  rpcFailure,
  sentenceHeaders,
} from '@/lib/monthly-sentence/api';
import { isUuid } from '@/lib/share/validation';
import { getServerUser } from '@/lib/supabase/getServerUser';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/** 덮으며를 남기거나 고친다. 바뀐 상태를 돌려준다. */
export async function PUT(request: Request) {
  const {
    data: { user },
    error: authError,
  } = await getServerUser();
  if (authError || !user) return unauthorized(sentenceHeaders);

  const json = await readJsonObject(request);
  const userBookId = json?.userBookId;
  const body = json?.body;
  const isPrivate = json?.isPrivate;
  if (typeof userBookId !== 'string' || !isUuid(userBookId)) {
    return badRequest('책을 확인해 주세요.');
  }
  if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > CLOSING_MAX) {
    return badRequest('글을 확인해 주세요. 10,000자까지 남길 수 있어요.');
  }
  if (typeof isPrivate !== 'boolean') {
    return badRequest('공개 범위를 확인해 주세요.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('save_book_closing', {
    p_user_book_id: userBookId,
    p_body: body,
    p_is_private: isPrivate,
  });
  if (error)
    return rpcFailure(
      error,
      '덮으며를 남기지 못했어요. 잠시 뒤 다시 해 주세요.',
      'Book closing API failed:'
    );
  return NextResponse.json({ closing: data }, { headers: sentenceHeaders });
}

/** 덮으며를 지운다. 바뀐 상태를 돌려준다. */
export async function DELETE(request: Request) {
  const {
    data: { user },
    error: authError,
  } = await getServerUser();
  if (authError || !user) return unauthorized(sentenceHeaders);

  const json = await readJsonObject(request);
  const userBookId = json?.userBookId;
  if (typeof userBookId !== 'string' || !isUuid(userBookId)) {
    return badRequest('책을 확인해 주세요.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('delete_book_closing', {
    p_user_book_id: userBookId,
  });
  if (error)
    return rpcFailure(
      error,
      '덮으며를 지우지 못했어요. 잠시 뒤 다시 해 주세요.',
      'Book closing API failed:'
    );
  return NextResponse.json({ closing: data }, { headers: sentenceHeaders });
}
