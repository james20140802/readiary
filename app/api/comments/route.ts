import { invalidBody, readJsonObject } from '@/lib/api/body';
import { rateLimitedByDb } from '@/lib/api/rateLimit';
import { serverError } from '@/lib/api/errors';
import { unauthorized } from '@/lib/api/auth';
import { trackServer } from '@/lib/analytics/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { notifyEntryEvent } from '@/lib/notifications/notify';
import { NextResponse } from 'next/server';
import { isUuid } from '@/lib/share/validation';

// GET: 댓글 목록 조회
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const entryId = searchParams.get('entry_id');
  const supabase = await createSupabaseServerClient();

  if (!entryId || !isUuid(entryId)) {
    return NextResponse.json({ error: 'entryId가 필요합니다.' }, { status: 400 });
  }

  // 로그인한 사용자만, 그리고 볼 수 있는 기록(본인 것이거나 공개 기록)의 댓글만 —
  // 예전엔 entry_id만 알면 누구나 댓글과 작성자 프로필을 읽을 수 있었다
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return unauthorized();

  const { data: entry } = await supabase
    .from('entries')
    .select('id, is_private, user_books!inner(user_id)')
    .eq('id', entryId)
    .maybeSingle();
  const owner = Array.isArray(entry?.user_books) ? entry?.user_books[0] : entry?.user_books;
  if (!entry) return NextResponse.json({ error: '기록을 찾을 수 없습니다.' }, { status: 404 });
  if (entry.is_private && owner?.user_id !== user.id) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 });
  }

  const { data, error } = await supabase
    .from('comments')
    .select(
      `
      *,
      profile:profiles(id, name, nickname, tag, profile_image, bio, created_at)
    `
    )
    .eq('entry_id', entryId)
    .order('created_at', { ascending: true }); // 과거 순 정렬

  if (error) return serverError('comments', error);
  return NextResponse.json(data);
}

// POST: 댓글 작성
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();

  // 현재 로그인 유저 확인
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return unauthorized();

  const body = await readJsonObject(request);
  if (!body) return invalidBody();
  // PostgreSQL returns UUIDs in lowercase regardless of the request's casing.
  const canonicalUuid = (value: unknown) =>
    typeof value === 'string' && isUuid(value) ? value.toLowerCase() : value;
  const entryId = canonicalUuid(body.entryId) as string;
  const parentId = canonicalUuid(body.parentId) as string | undefined;
  const client_comment_id = canonicalUuid(body.client_comment_id) as string | undefined;
  const { content } = body;

  if (client_comment_id !== undefined && !isUuid(client_comment_id)) {
    return NextResponse.json({ error: 'Invalid comment ID' }, { status: 400 });
  }

  if (!isUuid(entryId)) {
    return NextResponse.json({ error: 'entryId가 필요합니다.' }, { status: 400 });
  }

  const unavailable = () =>
    NextResponse.json({ error: '기록을 찾을 수 없습니다.' }, { status: 404 });
  const lookupFailed = () =>
    NextResponse.json({ error: '기록을 확인하지 못했습니다.' }, { status: 500 });

  // 세션 사용자의 RLS로 조회하고, 본인 또는 수락된 친구의 공개 기록인지 명시한다.
  // 외부 공유 링크의 활성화 여부는 댓글 작성 권한을 부여하지 않는다.
  const { data: entry, error: entryError } = await supabase
    .from('entries')
    .select('id, is_private, user_books!inner(user_id)')
    .eq('id', entryId)
    .maybeSingle();
  if (entryError) return lookupFailed();
  if (!entry) return unavailable();
  const ownerId = entry.user_books.user_id;
  if (ownerId !== user.id) {
    if (entry.is_private) return unavailable();
    const { data: friendship, error: friendshipError } = await supabase
      .from('friends')
      .select('id')
      .or(
        `and(user_id.eq.${user.id},friend_id.eq.${ownerId}),and(user_id.eq.${ownerId},friend_id.eq.${user.id})`
      )
      .eq('status', 'accepted')
      .limit(1)
      .maybeSingle();
    if (friendshipError) return lookupFailed();
    if (!friendship) return unavailable();
  }

  const { data, error } = await supabase
    .from('comments')
    .insert([
      {
        ...(client_comment_id ? { id: client_comment_id } : {}),
        entry_id: entryId,
        user_id: user.id,
        content,
        parent_id: parentId || null,
      },
    ])
    .select(
      `
      *,
      profile:profiles(id, name, nickname, tag, profile_image, bio, created_at)
    `
    )
    .single();

  // 짧은 시간·하루에 남길 수 있는 댓글 수를 넘었다(DB 트리거가 센다).
  const limited = rateLimitedByDb(error);
  if (limited) return limited;
  // 사전 검사 직후 비공개 전환·친구 해제가 일어나도 최종 RLS 거부를 404로 처리한다.
  if (error?.code === '42501') return unavailable();

  if (error?.code === '23505' && client_comment_id) {
    const { data: existing, error: readError } = await supabase
      .from('comments')
      .select('*, profile:profiles(id, name, nickname, tag, profile_image, bio, created_at)')
      .eq('id', client_comment_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (readError) return NextResponse.json({ error: 'Failed to read comment' }, { status: 500 });
    if (
      existing &&
      existing.user_id === user.id &&
      existing.entry_id === entryId &&
      existing.parent_id === (parentId || null) &&
      existing.content === content
    ) {
      return NextResponse.json(existing);
    }
    return NextResponse.json({ error: 'Comment ID already used' }, { status: 409 });
  }
  if (error) return serverError('comments', error);

  // 알림을 이 댓글 행에 매단다 — 댓글을 지우면 알림도 DB에서 함께 사라진다
  await notifyEntryEvent(supabase, entryId, 'comment', data.id);
  trackServer(
    user.id,
    { name: 'comment_added', target: 'entry' },
    { dedupeKey: `comment:${data.id}` }
  );

  return NextResponse.json(data);
}

// DELETE: 댓글 삭제
export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const commentId = searchParams.get('id');
  const supabase = await createSupabaseServerClient();

  if (!commentId) return NextResponse.json({ error: 'id가 필요합니다.' }, { status: 400 });

  // 1. 현재 로그인 유저 확인
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return unauthorized();

  // 2. 삭제 시도 (RLS 정책에 의해 본인 것만 삭제됨)
  const { error } = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    .eq('user_id', user.id); // 한 번 더 본인 확인

  if (error) return serverError('comments', error);

  return NextResponse.json({ success: true });
}
