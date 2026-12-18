import { serverError } from '@/lib/api/errors';
import { unauthorized } from '@/lib/api/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { validateNotificationIds } from '@/lib/notifications/validateNotificationIds';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return unauthorized();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 });
  }

  const { ids, clearOlderThan } = body as { ids?: unknown; clearOlderThan?: unknown };
  const hasIds = ids !== undefined;
  if (hasIds && !validateNotificationIds(ids)) {
    return NextResponse.json(
      { error: 'ids는 UUID 문자열 배열(최대 100개)이어야 합니다.' },
      { status: 400 }
    );
  }

  const hasClearOlderThan = clearOlderThan !== undefined;
  if (
    hasClearOlderThan &&
    (typeof clearOlderThan !== 'string' || Number.isNaN(Date.parse(clearOlderThan)))
  ) {
    return NextResponse.json(
      { error: 'clearOlderThan은 파싱 가능한 날짜 문자열이어야 합니다.' },
      { status: 400 }
    );
  }

  if (!hasIds && !hasClearOlderThan) {
    return NextResponse.json({ error: 'ids 또는 clearOlderThan이 필요합니다.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();

  if (hasIds) {
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('user_id', user.id)
      .in('id', ids as string[])
      .is('read_at', null);

    if (error) {
      return serverError('notifications/read', error);
    }
  }

  if (hasClearOlderThan) {
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('user_id', user.id)
      .lte('created_at', clearOlderThan as string)
      .is('read_at', null);

    if (error) {
      return serverError('notifications/read', error);
    }
  }

  return NextResponse.json({ ok: true });
}
