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

/** 화면이 열 때 본 글의 updated_at. 글이 없다고 봤으면 null이다. 글자를 그대로 RPC에 넘긴다(마이크로초를 잃지 않게). */
function isKnownUpdatedAt(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && !Number.isNaN(Date.parse(value)));
}
const KNOWN_MESSAGE = '다시 열어서 시도해 주세요.';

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
  const knownUpdatedAt = json?.knownUpdatedAt;
  if (typeof userBookId !== 'string' || !isUuid(userBookId)) {
    return badRequest('책을 확인해 주세요.');
  }
  if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > CLOSING_MAX) {
    return badRequest('글을 확인해 주세요. 10,000자까지 남길 수 있어요.');
  }
  if (typeof isPrivate !== 'boolean') {
    return badRequest('공개 범위를 확인해 주세요.');
  }
  if (!isKnownUpdatedAt(knownUpdatedAt)) return badRequest(KNOWN_MESSAGE);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('save_book_closing', {
    p_user_book_id: userBookId,
    // 앞뒤 빈 줄까지 깎아 저장한다 — 길이 검사도 깎은 글로 했다
    p_body: body.trim(),
    p_is_private: isPrivate,
    p_known_updated_at: knownUpdatedAt,
  });
  if (error)
    return rpcFailure(
      error,
      '책 후기를 남기지 못했어요. 잠시 뒤 다시 해 주세요.',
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
  const knownUpdatedAt = json?.knownUpdatedAt;
  if (typeof userBookId !== 'string' || !isUuid(userBookId)) {
    return badRequest('책을 확인해 주세요.');
  }
  if (!isKnownUpdatedAt(knownUpdatedAt)) return badRequest(KNOWN_MESSAGE);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('delete_book_closing', {
    p_user_book_id: userBookId,
    p_known_updated_at: knownUpdatedAt,
  });
  if (error)
    return rpcFailure(
      error,
      '책 후기를 지우지 못했어요. 잠시 뒤 다시 해 주세요.',
      'Book closing API failed:'
    );
  return NextResponse.json({ closing: data }, { headers: sentenceHeaders });
}
