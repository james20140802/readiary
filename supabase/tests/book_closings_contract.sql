-- 덮으며 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.
-- 역할: A(…001)는 주인, C(…003)는 수락된 친구, D(…004)는 남, G(…007)는 탈퇴 유예 중인 계정(C의 친구)이다.
-- 책(모두 A의 것): B1(…011)은 완독, B2(…021)는 읽는 중, B3(…041)은 완독이고 글이 없다. GB(…071)는 G의 완독 책.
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

-- 두 값이 글자 하나까지 같아야 한다(jsonb 비교와 텍스트 비교를 모두 본다).
create function t.same(p_label text, p_a jsonb, p_b jsonb) returns void language plpgsql as $$
begin
  if p_a is distinct from p_b or p_a::text is distinct from p_b::text then
    raise exception '%: % differs from %', p_label, p_a, p_b;
  end if;
end;
$$;

create function t.id(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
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

-- p_viewer가 책 p_book의 덮으며를 읽는다.
create function t.get(p_viewer int, p_book int) returns jsonb language plpgsql as $$
begin
  perform t.as_user(t.id(p_viewer));
  return public.get_book_closing(t.id(p_book));
end;
$$;

-- 화면이 알고 있는 updated_at — 본인이 읽은 get_book_closing 응답의 글자를 그대로 되돌려 쓴다(없으면 null).
create function t.known(p_user int, p_book int) returns timestamptz language plpgsql as $$
begin
  return (t.get(p_user, p_book) #>> '{closing,updatedAt}')::timestamptz;
end;
$$;

-- p_user가 책 p_book에 글을 저장한다. 지금 글의 updated_at을 알고 있는 화면처럼 부른다.
create function t.save(p_user int, p_book int, p_body text, p_private boolean default false) returns jsonb language plpgsql as $$
declare v_known timestamptz := t.known(p_user, p_book);
begin
  perform t.as_user(t.id(p_user));
  return public.save_book_closing(t.id(p_book), p_body, p_private, v_known);
end;
$$;

create function t.del(p_user int, p_book int) returns jsonb language plpgsql as $$
declare v_known timestamptz := t.known(p_user, p_book);
begin
  perform t.as_user(t.id(p_user));
  return public.delete_book_closing(t.id(p_book), v_known);
end;
$$;

-- ── 자료 ────────────────────────────────────────────────────
insert into auth.users(id) select t.id(n) from unnest(array[1, 3, 4, 7]) n;
insert into public.profiles(id, name, nickname, tag) select id, 'Test', id::text, '0001' from auth.users;
insert into public.books(id, title, author) values
  (t.id(10), '첫째 책', '지은이'), (t.id(20), '둘째 책', '지은이'), (t.id(40), '셋째 책', '지은이'), (t.id(70), '유예 책', '지은이');
insert into public.user_books(id, user_id, book_id, is_finished) values
  (t.id(11), t.id(1), t.id(10), true),
  (t.id(21), t.id(1), t.id(20), false),
  (t.id(41), t.id(1), t.id(40), true),
  (t.id(71), t.id(7), t.id(70), true);
insert into public.friends(user_id, friend_id, status, accepted_at) values
  (t.id(1), t.id(3), 'accepted', now()),
  (t.id(7), t.id(3), 'accepted', now());

-- ── 권한: 부를 수 있는 사람과 정의 ──────────────────────────
do $$
declare
  fn text;
  v_bad text;
begin
  foreach fn in array array[
    'public.get_book_closing(uuid)',
    'public.save_book_closing(uuid,text,boolean,timestamptz)',
    'public.delete_book_closing(uuid,timestamptz)'
  ] loop
    if has_function_privilege('anon', fn, 'execute') then raise exception 'anon must not execute %', fn; end if;
    if not has_function_privilege('authenticated', fn, 'execute') then raise exception 'authenticated must execute %', fn; end if;
  end loop;

  select string_agg(p.proname, ',') into v_bad from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('get_book_closing', 'save_book_closing', 'delete_book_closing')
    and (not p.prosecdef or not coalesce(p.proconfig, '{}') @> array['search_path=""']);
  if v_bad is not null then raise exception 'must be security definer with empty search_path: %', v_bad; end if;

  -- 로그인하지 않으면 거부한다.
  perform set_config('request.jwt.claims', '', false);
  perform t.fails('no login get', $q$select public.get_book_closing(t.id(11))$q$, 'Authentication required');
  perform t.fails('no login save', $q$select public.save_book_closing(t.id(11), '글', false, null)$q$, 'Authentication required');
  perform t.fails('no login delete', $q$select public.delete_book_closing(t.id(11), null)$q$, 'Authentication required');
end;
$$;

-- ── 쓰기와 읽기: 본인·친구·남 ────────────────────────────────
do $$
declare
  v jsonb;
  v_created timestamptz;
  v_body text := E'읽는 내내\n숨을 고르며';
begin
  -- 글이 없을 때
  perform t.eq('own empty', t.get(1, 11), '{"mode":"own","closing":null}');
  perform t.eq('friend empty', t.get(3, 11), '{"mode":"friend","closing":null}');
  perform t.eq('stranger empty', t.get(4, 11), '{"mode":"none"}');
  perform t.eq('missing book', t.get(1, 999), '{"mode":"none"}');

  -- 저장: 본인 응답에는 줄바꿈까지 같은 본문이 있고 공개다.
  v := t.save(1, 11, v_body);
  if v ->> 'mode' <> 'own' then raise exception 'save must return own view: %', v; end if;
  if v #>> '{closing,body}' is distinct from v_body then raise exception 'body must keep newline: %', v; end if;
  if (v #> '{closing,isPrivate}') is distinct from 'false'::jsonb then raise exception 'isPrivate must be false: %', v; end if;
  perform t.eq('own get', t.get(1, 11), v);

  -- 친구는 mode와 body·createdAt만 본다.
  v := t.get(3, 11);
  perform t.eq('friend mode', v -> 'mode', '"friend"');
  perform t.eq('friend body', v #> '{closing,body}', to_jsonb(v_body));
  perform t.eq('friend closing keys',
    (select jsonb_agg(k order by k) from jsonb_object_keys(v -> 'closing') k), '["body","createdAt"]');
  perform t.eq('stranger sees none', t.get(4, 11), '{"mode":"none"}');

  -- 나만 보기로 고친다: created_at은 그대로, updated_at만 움직인다.
  -- now()는 한 문장 안에서 멈추므로, 시각을 과거로 돌려 놓고 고친다.
  update public.book_closings set created_at = now() - interval '1 day', updated_at = now() - interval '1 day'
    where user_book_id = t.id(11);
  select created_at into v_created from public.book_closings where user_book_id = t.id(11);
  v := t.save(1, 11, v_body, true);
  if (select created_at from public.book_closings where user_book_id = t.id(11)) is distinct from v_created then
    raise exception 'created_at must stay on update';
  end if;
  if (select updated_at from public.book_closings where user_book_id = t.id(11)) <= v_created then
    raise exception 'updated_at must move on update';
  end if;
  if (v #> '{closing,isPrivate}') is distinct from 'true'::jsonb then raise exception 'isPrivate must be true: %', v; end if;

  -- 친구에게 나만 보기 글은 글 없는 책(B3)과 글자 하나까지 같다.
  perform t.same('private looks like none', t.get(3, 11), t.get(3, 41));
  perform t.eq('private friend shape', t.get(3, 11), '{"mode":"friend","closing":null}');
  if t.get(3, 11)::text like '%숨을%' or t.get(3, 11)::text like '%isPrivate%' or t.get(3, 11)::text like '%updatedAt%' then
    raise exception 'private closing leaked to friend';
  end if;

  -- 공개로 되돌리면 다시 보인다.
  perform t.save(1, 11, v_body, false);
  perform t.eq('public again', t.get(3, 11) #> '{closing,body}', to_jsonb(v_body));
  -- p_is_private가 null이면 공개로 본다.
  perform t.save(1, 11, v_body, null);
  perform t.eq('null private is public', t.get(1, 11) #> '{closing,isPrivate}', 'false'::jsonb);

  -- 읽는 중으로 돌리면 친구에게는 사라지고 본인에게는 남는다. 저장·지우기는 막힌다.
  update public.user_books set is_finished = false where id = t.id(11);
  perform t.same('unfinished looks like none', t.get(3, 11), t.get(3, 41));
  perform t.eq('unfinished own keeps', t.get(1, 11) #> '{closing,body}', to_jsonb(v_body));
  perform t.as_user(t.id(1));
  perform t.fails('unfinished save', format('select public.save_book_closing(%L, %L, false, null)', t.id(11), '글'), 'not_finished');
  perform t.fails('unfinished delete', format('select public.delete_book_closing(%L, null)', t.id(11)), 'not_finished');
  -- 다시 완독하면 친구에게 다시 보인다.
  update public.user_books set is_finished = true where id = t.id(11);
  perform t.eq('finished again', t.get(3, 11) #> '{closing,body}', to_jsonb(v_body));
end;
$$;

-- ── 거절 ────────────────────────────────────────────────────
do $$
begin
  perform t.as_user(t.id(1));
  perform t.fails('reading book', format('select public.save_book_closing(%L, %L, false, null)', t.id(21), '글'), 'not_finished');
  perform t.fails('blank body', format('select public.save_book_closing(%L, %L, false, null)', t.id(41), E' \n\t '), 'invalid_body');
  perform t.fails('empty body', format('select public.save_book_closing(%L, %L, false, null)', t.id(41), ''), 'invalid_body');
  perform t.fails('too long', format('select public.save_book_closing(%L, %L, false, null)', t.id(41), repeat('가', 10001)), 'invalid_body');
  perform t.fails('null body', format('select public.save_book_closing(%L, null, false, null)', t.id(41)), 'invalid_body');
  perform t.fails('missing book save', format('select public.save_book_closing(%L, %L, false, null)', t.id(999), '글'), 'invalid_book');
  perform t.fails('missing book delete', format('select public.delete_book_closing(%L, null)', t.id(999)), 'invalid_book');

  perform t.as_user(t.id(3));
  perform t.fails('friend save', format('select public.save_book_closing(%L, %L, false, null)', t.id(11), '글'), 'invalid_book');
  perform t.fails('friend delete', format('select public.delete_book_closing(%L, null)', t.id(11)), 'invalid_book');

  -- 테이블 CHECK도 RPC처럼 줄바꿈·탭뿐인 글을 거른다(쓰기 권한이 없으므로 소유자 권한으로 직접 넣어 본다).
  perform t.fails('table check newline-only',
    format('insert into public.book_closings(user_book_id, user_id, body) values (%L, %L, %L)', t.id(41), t.id(1), E'\n\n\t\n'),
    'new row for relation "book_closings" violates check constraint "book_closings_body_check"');

  -- 경계: 정확히 10000자는 통과한다.
  perform t.save(1, 41, repeat('가', 10000));
  if (select char_length(body) from public.book_closings where user_book_id = t.id(41)) <> 10000 then
    raise exception '10000 chars must be saved';
  end if;
  delete from public.book_closings where user_book_id = t.id(41);
end;
$$;

-- ── 다른 화면이 바꾼 글: 알고 있던 updated_at이 다르면 stale_closing ──
do $$
declare
  v_body text;
  v_old timestamptz;
  v_text text;
  v jsonb;
begin
  -- B11에는 글이 있다. 글이 없다고 믿는(null) 화면은 덮어쓰지 못하고 글은 그대로다.
  select body into v_body from public.book_closings where user_book_id = t.id(11);
  perform t.as_user(t.id(1));
  perform t.fails('stale null save', format('select public.save_book_closing(%L, %L, false, null)', t.id(11), '빈 화면의 글'), 'stale_closing');
  if (select body from public.book_closings where user_book_id = t.id(11)) is distinct from v_body then
    raise exception 'stale save must not change the stored body';
  end if;

  -- 글이 없는 책(B3)에 있다고 믿는 시각을 보내도 막는다.
  perform t.as_user(t.id(1));
  perform t.fails('stale known on empty', format('select public.save_book_closing(%L, %L, false, %L)', t.id(41), '글', now()), 'stale_closing');
  if exists (select 1 from public.book_closings where user_book_id = t.id(41)) then
    raise exception 'stale save must not insert';
  end if;

  -- 한 화면이 시각을 알고 있는 사이 다른 화면이 고치면, 옛 시각으로는 고치지도 지우지도 못한다.
  update public.book_closings set updated_at = now() - interval '1 hour' where user_book_id = t.id(11);
  v_old := t.known(1, 11);
  perform t.save(1, 11, '다른 기기에서 고친 글');
  perform t.as_user(t.id(1));
  perform t.fails('stale old save', format('select public.save_book_closing(%L, %L, false, %L)', t.id(11), '옛 화면의 글', v_old), 'stale_closing');
  perform t.fails('stale old delete', format('select public.delete_book_closing(%L, %L)', t.id(11), v_old), 'stale_closing');
  perform t.fails('stale null delete', format('select public.delete_book_closing(%L, null)', t.id(11)), 'stale_closing');
  perform t.eq('stale keeps other text', t.get(1, 11) #> '{closing,body}', to_jsonb('다른 기기에서 고친 글'::text));

  -- 응답의 updatedAt 글자를 그대로 되돌려 보내면 통과한다(마이크로초까지 왕복).
  v_text := t.get(1, 11) #>> '{closing,updatedAt}';
  perform t.as_user(t.id(1));
  v := public.save_book_closing(t.id(11), '새로 읽고 고친 글', false, v_text::timestamptz);
  perform t.eq('fresh save', v #> '{closing,body}', to_jsonb('새로 읽고 고친 글'::text));
end;
$$;

-- ── 지우기 ──────────────────────────────────────────────────
do $$
begin
  perform t.eq('delete', t.del(1, 11), '{"mode":"own","closing":null}');
  perform t.eq('delete again', t.del(1, 11), '{"mode":"own","closing":null}');
  perform t.eq('friend after delete', t.get(3, 11), '{"mode":"friend","closing":null}');
end;
$$;

-- ── 탈퇴 유예 ───────────────────────────────────────────────
do $$
begin
  perform t.save(7, 71, '유예 전에 쓴 글');
  perform t.eq('G friend sees before', t.get(3, 71) #> '{closing,body}', to_jsonb('유예 전에 쓴 글'::text));
  insert into public.account_deletions (user_id, purge_after) values (t.id(7), now());
  perform t.as_user(t.id(7));
  perform t.fails('pending save', format('select public.save_book_closing(%L, %L, false, null)', t.id(71), '새 글'), 'account_pending_deletion');
  perform t.fails('pending delete', format('select public.delete_book_closing(%L, null)', t.id(71)), 'account_pending_deletion');
  perform t.eq('pending hidden from friend', t.get(3, 71), '{"mode":"none"}');
  delete from public.account_deletions where user_id = t.id(7);
end;
$$;

-- ── 책을 지우면 글도 사라진다 ────────────────────────────────
do $$
begin
  perform t.save(1, 41, '지워질 글');
  delete from public.user_books where id = t.id(41);
  if exists (select 1 from public.book_closings where user_book_id = t.id(41)) then
    raise exception 'closing must cascade with the book';
  end if;
end;
$$;

-- ── table-rls: 테이블은 본인 읽기만 ──────────────────────────
do $$ begin perform t.save(1, 11, '남은 글'); end; $$;
set role authenticated;
do $$
declare n int;
begin
  perform t.as_user(t.id(1));
  select count(*) into n from public.book_closings;
  if n <> 1 then raise exception 'owner must read own closing, got %', n; end if;

  perform t.as_user(t.id(3));
  select count(*) into n from public.book_closings;
  if n <> 0 then raise exception 'table-rls: friend must not read closings, got %', n; end if;

  perform t.fails('table-rls insert',
    format('insert into public.book_closings(user_book_id, user_id, body) values (%L, %L, %L)', t.id(21), t.id(3), '글'),
    'permission denied for table book_closings');
  perform t.as_user(t.id(1));
  perform t.fails('direct update', $q$update public.book_closings set body = body$q$,
    'permission denied for table book_closings');
  perform t.fails('direct delete', $q$delete from public.book_closings$q$,
    'permission denied for table book_closings');
end;
$$;
reset role;

-- ── anon: 로그인하지 않은 역할은 실행하지 못한다 ──────────────
set role anon;
do $$
begin
  perform t.fails('anon get', $q$select public.get_book_closing(t.id(11))$q$,
    'permission denied for function get_book_closing');
  perform t.fails('anon save', $q$select public.save_book_closing(t.id(11), '글', false, null)$q$,
    'permission denied for function save_book_closing');
  perform t.fails('anon delete', $q$select public.delete_book_closing(t.id(11), null)$q$,
    'permission denied for function delete_book_closing');
end;
$$;
reset role;
