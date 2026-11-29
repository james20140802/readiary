-- 이 책의 문장 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.
-- 역할: A(…001)는 주인, C(…003)는 수락된 친구, D(…004)는 남이다. G1~G3(…007~…009)은 탈퇴 유예 중인 계정이다.
-- 책: B1(…011)은 공개 문장 q1·q2, 비공개 문장 p1, 생각만 있는 n1. B2(…021)는 비공개 문장 p2뿐. B3(…041)은 기록 없음.
-- 자료는 소유자 권한으로 넣고, 읽기·쓰기 RPC는 jwt claims로 사람을 바꿔 부른다.

-- ── 테스트 도구 ──────────────────────────────────────────────
create schema t;
grant usage on schema t to authenticated, anon;

create function t.as_user(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, false);
$$;

create function t.eq(p_label text, p_got jsonb, p_want jsonb) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception '%: got % want %', p_label, p_got, p_want;
  end if;
end;
$$;

create function t.id(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;

-- 친구에게 가는 응답 어디에도 이 글자가 없어야 한다(비공개 기록의 id, 본인 전용 키).
create function t.no_trace(p_label text, p_json jsonb) returns void language plpgsql as $$
declare needle text;
begin
  foreach needle in array array[
    t.id(103)::text, t.id(201)::text, '비공개 문장', 'source', 'friendFallback', 'picked', 'auto'
  ] loop
    if p_json::text like '%' || needle || '%' then
      raise exception '%: leaked % in %', p_label, needle, p_json;
    end if;
  end loop;
end;
$$;

-- p_viewer가 책 p_book을 읽는다.
create function t.get(p_viewer int, p_book int) returns jsonb language plpgsql as $$
begin
  perform t.as_user(t.id(p_viewer));
  return public.get_book_sentence(t.id(p_book));
end;
$$;

-- A가 책 p_book에 기록 p_entry를 고른다(null이면 지운다).
create function t.pick(p_book int, p_entry int) returns jsonb language plpgsql as $$
begin
  perform t.as_user(t.id(1));
  return public.set_book_sentence(t.id(p_book), case when p_entry is null then null else t.id(p_entry) end);
end;
$$;

-- 본인 모양.
create function t.own(p_entry int, p_source text, p_fallback text default null) returns jsonb language sql as $$
  select jsonb_build_object(
    'mode', 'own',
    'entryId', case when p_entry is null then null else t.id(p_entry) end,
    'source', p_source,
    'friendFallback', p_fallback);
$$;

-- 친구 모양.
create function t.friend(p_entry int) returns jsonb language sql as $$
  select jsonb_build_object('mode', 'friend', 'entryId', case when p_entry is null then null else t.id(p_entry) end);
$$;

create function t.fails(p_label text, p_sql text, p_message text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm <> p_message then raise exception '%: got error % want %', p_label, sqlerrm, p_message; end if;
    return;
  end;
  raise exception '%: expected error %', p_label, p_message;
end;
$$;

update public.feature_rollouts set enabled = true, percentage = 100 where key = 'entry_reflections';

-- ── 자료 ────────────────────────────────────────────────────
insert into auth.users(id) select t.id(n) from unnest(array[1, 3, 4, 7, 8, 9]) n;
insert into public.profiles(id, name, nickname, tag) select id, 'Test', id::text, '0001' from auth.users;
insert into public.books(id, title, author) values
  (t.id(10), '첫째 책', '지은이'), (t.id(20), '둘째 책', '지은이'), (t.id(40), '셋째 책', '지은이');
insert into public.user_books(id, user_id, book_id) values
  (t.id(11), t.id(1), t.id(10)), (t.id(21), t.id(1), t.id(20)), (t.id(41), t.id(1), t.id(40));
insert into public.friends(user_id, friend_id, status, accepted_at) values
  (t.id(1), t.id(3), 'accepted', now());

insert into public.entries(id, user_book_id, date, quote, note, is_private, created_at) values
  (t.id(101), t.id(11), '2026-11-02', '공개 문장 큐원', null, false, '2026-11-02 01:00+00'),
  (t.id(102), t.id(11), '2026-11-05', '공개 문장 큐투', null, false, '2026-11-05 01:00+00'),
  (t.id(103), t.id(11), '2026-11-08', '비공개 문장 피원', null, true, '2026-11-08 01:00+00'),
  (t.id(104), t.id(11), '2026-11-10', null, '생각만 남김', false, '2026-11-10 01:00+00'),
  (t.id(201), t.id(21), '2026-11-03', '비공개 문장 피투', null, true, '2026-11-03 01:00+00');

-- q1에 좋아요 2, q2에 1.
insert into public.likes(user_id, entry_id) values
  (t.id(3), t.id(101)), (t.id(4), t.id(101)), (t.id(3), t.id(102));

-- ── 권한: 부를 수 있는 사람과 정의 ──────────────────────────
do $$
declare
  fn text;
  v_bad text;
begin
  foreach fn in array array[
    'public.get_book_sentence(uuid)',
    'public.set_book_sentence(uuid,uuid)'
  ] loop
    if has_function_privilege('anon', fn, 'execute') then raise exception 'anon must not execute %', fn; end if;
    if not has_function_privilege('authenticated', fn, 'execute') then raise exception 'authenticated must execute %', fn; end if;
  end loop;

  -- 내부 함수는 아무도 직접 부르지 못한다.
  if has_function_privilege('anon', 'public.book_sentence_resolve(uuid,uuid[],boolean)', 'execute')
    or has_function_privilege('authenticated', 'public.book_sentence_resolve(uuid,uuid[],boolean)', 'execute') then
    raise exception 'book_sentence_resolve must not be executable';
  end if;

  select string_agg(p.proname, ',') into v_bad from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('get_book_sentence', 'set_book_sentence', 'book_sentence_resolve')
    and (not p.prosecdef or not coalesce(p.proconfig, '{}') @> array['search_path=""']);
  if v_bad is not null then raise exception 'must be security definer with empty search_path: %', v_bad; end if;

  -- 로그인하지 않으면 거부한다.
  perform set_config('request.jwt.claims', '', false);
  perform t.fails('no login get', $q$select public.get_book_sentence(t.id(11))$q$, 'Authentication required');
  perform t.fails('no login set', $q$select public.set_book_sentence(t.id(11), t.id(101))$q$, 'Authentication required');
end;
$$;

-- ── auto: 고르지 않은 책은 자동 기준 ─────────────────────────
do $$
begin
  -- auto-likes: 설정이 없으면 좋아요가 가장 많은 문장
  perform t.eq('auto-likes', t.get(1, 11), t.own(101, 'auto'));

  -- auto-recent: 날짜가 가장 늦은 문장(나만 보기 문장도 내게는 후보다)
  perform t.as_user(t.id(1));
  perform public.set_monthly_sentence_rule('recent');
  perform t.eq('auto-recent', t.get(1, 11), t.own(103, 'auto'));

  -- 이어 남긴 생각이 켜져 있으면 생각이 가장 많은 문장
  insert into public.entry_reflections(id, entry_id, user_id, body, is_private)
    values (gen_random_uuid(), t.id(102), t.id(1), '큐투에 남긴 생각', true);
  perform t.as_user(t.id(1));
  perform public.set_monthly_sentence_rule('reflections');
  perform t.eq('auto-reflections', t.get(1, 11), t.own(102, 'auto'));

  -- auto-reflections-off: 꺼지면 최근으로 계산한다
  update public.feature_rollouts set enabled = false where key = 'entry_reflections';
  perform t.eq('auto-reflections-off', t.get(1, 11), t.own(103, 'auto'));
  update public.feature_rollouts set enabled = true where key = 'entry_reflections';

  perform t.as_user(t.id(1));
  perform public.set_monthly_sentence_rule('likes');
  perform t.eq('back to likes', t.get(1, 11), t.own(101, 'auto'));
end;
$$;

-- ── pick: 직접 고른다 ────────────────────────────────────────
do $$
begin
  -- pick-public
  perform t.eq('pick-public returns', t.pick(11, 102), t.own(102, 'picked'));
  perform t.eq('pick-public get', t.get(1, 11), t.own(102, 'picked'));
  perform t.eq('pick-public friend', t.get(3, 11), t.friend(102));

  -- pick-private-other: 나만 보기 문장을 골라도 그 책에 공개 문장이 있다
  perform t.eq('pick-private-other returns', t.pick(11, 103), t.own(103, 'picked', 'other'));
  perform t.eq('pick-private-other get', t.get(1, 11), t.own(103, 'picked', 'other'));

  -- friend-skips-private: 친구에게는 공개 문장 안에서 자동 기준
  perform t.eq('friend-skips-private', t.get(3, 11), t.friend(101));
  perform t.no_trace('friend-skips-private', t.get(3, 11));

  -- pick-private-none: 그 책에 공개 문장이 없다
  perform t.eq('pick-private-none', t.pick(21, 201), t.own(201, 'picked', 'none'));

  -- friend-no-public
  perform t.eq('friend-no-public', t.get(3, 21), t.friend(null));
  perform t.no_trace('friend-no-public', t.get(3, 21));

  -- 다른 책의 선택은 서로 섞이지 않는다
  perform t.eq('picks are per book', t.get(1, 11), t.own(103, 'picked', 'other'));
end;
$$;

-- ── stale pick: 고른 뒤 기록이 바뀐다 ────────────────────────
do $$
begin
  -- later-private: 고른 공개 기록을 나만 보기로 바꾸면 선택은 남고 친구 화면만 바뀐다
  perform t.pick(11, 102);
  update public.entries set is_private = true where id = t.id(102);
  perform t.eq('later-private own', t.get(1, 11), t.own(102, 'picked', 'other'));
  perform t.eq('later-private friend', t.get(3, 11), t.friend(101));
  update public.entries set is_private = false where id = t.id(102);

  -- quote-cleared: 문장을 지우면 선택이 무시되고, 되돌리면 다시 살아난다
  update public.entries set quote = null, note = '생각만' where id = t.id(102);
  perform t.eq('quote-cleared', t.get(1, 11), t.own(101, 'auto'));
  update public.entries set quote = '공개 문장 큐투', note = null where id = t.id(102);
  perform t.eq('quote-restored', t.get(1, 11), t.own(102, 'picked'));

  -- moved-book: 기록을 다른 책으로 옮기면 그 책의 선택이 무효이고, 옮겨 간 책의 선택도 아니다
  update public.entries set user_book_id = t.id(41) where id = t.id(102);
  perform t.eq('moved-book from', t.get(1, 11), t.own(101, 'auto'));
  perform t.eq('moved-book to', t.get(1, 41), t.own(102, 'auto'));
  update public.entries set user_book_id = t.id(11) where id = t.id(102);
  perform t.eq('moved-book back', t.get(1, 11), t.own(102, 'picked'));
  perform t.eq('moved-book empty again', t.get(1, 41), t.own(null, null));
end;
$$;

-- ── unset · empty · stranger ─────────────────────────────────
do $$
begin
  perform t.eq('unset', t.pick(11, null), t.own(101, 'auto'));
  if exists (select 1 from public.book_sentence_picks where user_book_id = t.id(11)) then
    raise exception 'unset must delete the row';
  end if;
  -- 고르지 않은 책을 다시 비워도 괜찮다
  perform t.eq('unset twice', t.pick(11, null), t.own(101, 'auto'));

  perform t.eq('no-quotes', t.get(1, 41), t.own(null, null));
  perform t.eq('no-quotes friend', t.get(3, 41), t.friend(null));

  perform t.eq('stranger', t.get(4, 11), '{"mode":"none"}');
  perform t.eq('missing book', t.get(1, 999), '{"mode":"none"}');
end;
$$;

-- ── invalid: 고를 수 없는 것 ─────────────────────────────────
do $$
begin
  perform t.pick(11, 102);
  perform t.as_user(t.id(1));
  -- invalid-entry: 문장이 없는 기록, 다른 책의 기록, 없는 기록
  perform t.fails('invalid-entry note only', format('select public.set_book_sentence(%L, %L)', t.id(11), t.id(104)), 'invalid_entry');
  perform t.fails('invalid-entry other book', format('select public.set_book_sentence(%L, %L)', t.id(11), t.id(201)), 'invalid_entry');
  perform t.fails('invalid-entry missing', format('select public.set_book_sentence(%L, %L)', t.id(11), t.id(999)), 'invalid_entry');
  perform t.fails('invalid-book missing', format('select public.set_book_sentence(%L, %L)', t.id(999), t.id(101)), 'invalid_book');

  -- invalid-book: 남의 책
  perform t.as_user(t.id(3));
  perform t.fails('invalid-book', format('select public.set_book_sentence(%L, %L)', t.id(11), t.id(101)), 'invalid_book');
  perform t.fails('invalid-book unset', format('select public.set_book_sentence(%L, null)', t.id(11)), 'invalid_book');

  perform t.eq('failed picks keep the pick', t.get(1, 11), t.own(102, 'picked'));
  perform t.pick(11, null);
end;
$$;

-- ── pending deletion ─────────────────────────────────────────
do $$
begin
  -- inactive-liker: 탈퇴 유예 중인 계정의 좋아요는 세지 않는다(q2: 1 + 3, q1: 2)
  insert into public.likes(user_id, entry_id) select t.id(n), t.id(102) from unnest(array[7, 8, 9]) n;
  insert into public.account_deletions (user_id, purge_after) select t.id(n), now() from unnest(array[7, 8, 9]) n;
  perform t.eq('inactive-liker', t.get(1, 11), t.own(101, 'auto'));
  perform t.eq('inactive-liker friend', t.get(3, 11), t.friend(101));
  delete from public.account_deletions where user_id in (t.id(7), t.id(8), t.id(9));
  perform t.eq('liker back', t.get(1, 11), t.own(102, 'auto'));
  delete from public.likes where user_id in (t.id(7), t.id(8), t.id(9));

  -- 주인이 유예에 들어가면 친구에게 보이지 않고, 주인은 고르지 못한다
  insert into public.account_deletions (user_id, purge_after) values (t.id(1), now());
  perform t.eq('owner pending hidden', t.get(3, 11), '{"mode":"none"}');
  perform t.as_user(t.id(1));
  begin
    perform public.set_book_sentence(t.id(11), t.id(102));
    raise exception 'pending owner must not pick';
  exception when others then
    if sqlerrm = 'pending owner must not pick' then raise; end if;
  end;
  delete from public.account_deletions where user_id = t.id(1);
  perform t.eq('owner back', t.get(3, 11), t.friend(101));
end;
$$;

-- ── entry-deleted: 고른 기록을 지우면 선택도 사라진다 ─────────
do $$
begin
  insert into public.entries(id, user_book_id, date, quote, is_private, created_at)
    values (t.id(105), t.id(11), '2026-10-01', '지울 문장', false, '2026-10-01 01:00+00');
  perform t.eq('pick before delete', t.pick(11, 105), t.own(105, 'picked'));
  delete from public.entries where id = t.id(105);
  if exists (select 1 from public.book_sentence_picks where entry_id = t.id(105) or user_book_id = t.id(11)) then
    raise exception 'entry-deleted: pick must cascade with the entry';
  end if;
  perform t.eq('entry-deleted get', t.get(1, 11), t.own(101, 'auto'));

  -- 책을 지우면 선택도 사라진다
  perform t.pick(21, 201);
  delete from public.entries where user_book_id = t.id(21);
  delete from public.user_books where id = t.id(21);
  if exists (select 1 from public.book_sentence_picks where user_book_id = t.id(21)) then
    raise exception 'book-deleted: pick must cascade with the book';
  end if;
end;
$$;

-- ── resolve: 여러 책을 한 번에, 후보가 있는 책만 ──────────────
do $$
declare v jsonb;
begin
  perform t.pick(11, 102);
  select jsonb_agg(jsonb_build_array(r.user_book_id, r.entry_id, r.source) order by r.user_book_id) into v
  from public.book_sentence_resolve(t.id(1), null, false) r;
  perform t.eq('resolve all books', v, jsonb_build_array(jsonb_build_array(t.id(11), t.id(102), 'picked')));
  select jsonb_agg(jsonb_build_array(r.user_book_id, r.entry_id, r.source)) into v
  from public.book_sentence_resolve(t.id(1), array[t.id(41)], false) r;
  perform t.eq('resolve empty book', v, null);

  -- 모든 책을 한 번에 볼 때도 옮겨 간 기록의 선택은 어느 책의 선택도 아니다
  update public.entries set user_book_id = t.id(41) where id = t.id(102);
  select jsonb_agg(jsonb_build_array(r.user_book_id, r.entry_id, r.source) order by r.user_book_id) into v
  from public.book_sentence_resolve(t.id(1), null, false) r;
  perform t.eq('resolve all moved', v, jsonb_build_array(
    jsonb_build_array(t.id(11), t.id(101), 'auto'), jsonb_build_array(t.id(41), t.id(102), 'auto')));
  update public.entries set user_book_id = t.id(11) where id = t.id(102);
end;
$$;

-- ── table-rls: 테이블은 본인 읽기만 ──────────────────────────
set role authenticated;
do $$
declare n int;
begin
  perform t.as_user(t.id(1));
  select count(*) into n from public.book_sentence_picks;
  if n <> 1 then raise exception 'owner must read own pick, got %', n; end if;

  perform t.as_user(t.id(3));
  select count(*) into n from public.book_sentence_picks;
  if n <> 0 then raise exception 'table-rls: friend must not read picks, got %', n; end if;

  perform t.fails('table-rls insert',
    format('insert into public.book_sentence_picks(user_book_id, user_id, entry_id) values (%L, %L, %L)', t.id(41), t.id(3), t.id(101)),
    'permission denied for table book_sentence_picks');

  perform t.as_user(t.id(1));
  perform t.fails('direct update pick', $q$update public.book_sentence_picks set entry_id = entry_id$q$,
    'permission denied for table book_sentence_picks');
  perform t.fails('direct delete pick', $q$delete from public.book_sentence_picks$q$,
    'permission denied for table book_sentence_picks');
end;
$$;
reset role;

-- ── anon: 로그인하지 않은 역할은 실행하지 못한다 ──────────────
set role anon;
do $$
begin
  perform t.fails('anon get', $q$select public.get_book_sentence(t.id(11))$q$,
    'permission denied for function get_book_sentence');
  perform t.fails('anon set', $q$select public.set_book_sentence(t.id(11), t.id(101))$q$,
    'permission denied for function set_book_sentence');
end;
$$;
reset role;
