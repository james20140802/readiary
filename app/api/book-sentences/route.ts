import { NextResponse } from 'next/server';
import { unauthorized } from '@/lib/api/auth';
import {
  badRequest,
  readJsonObject,
  rpcFailure,
  sentenceHeaders,
} from '@/lib/monthly-sentence/api';
import { isUuid } from '@/lib/share/validation';
import { getServerUser } from '@/lib/supabase/getServerUser';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/** 이 책의 문장을 고르거나(entryId) 자동으로 되돌린다(null). 바뀐 상태를 돌려준다. */
export async function PUT(request: Request) {
  const {
    data: { user },
    error: authError,
  } = await getServerUser();
  if (authError || !user) return unauthorized(sentenceHeaders);

  const body = await readJsonObject(request);
  const userBookId = body?.userBookId;
  const entryId = body?.entryId;
  if (typeof userBookId !== 'string' || !isUuid(userBookId)) {
    return badRequest('책을 확인해 주세요.');
  }
  if (entryId !== null && (typeof entryId !== 'string' || !isUuid(entryId))) {
    return badRequest('기록을 확인해 주세요.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('set_book_sentence', {
    p_user_book_id: userBookId,
    p_entry_id: entryId,
  });
  if (error)
    return rpcFailure(
      error,
      '문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.',
      'Book sentence API failed:'
    );
  return NextResponse.json({ sentence: data }, { headers: sentenceHeaders });
}
