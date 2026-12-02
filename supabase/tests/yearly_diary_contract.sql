-- 해마다 일기장 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.
-- 역할: A(…001)는 주인, C(…003)는 수락된 친구, D(…004)는 남이다.
-- 책(모두 A의 것): B1~B7은 user_books …011/021/031/041/051/061/071(book은 …010/…020/…).
-- 자료는 소유자 권한으로 넣고, RPC는 jwt claims로 사람을 바꿔 부른다.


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


create function t.yr(p_user int, p_year int) returns jsonb language plpgsql as $$
begin
  perform t.as_user(t.id(p_user));
  return public.get_diary_year(p_year);
end;
$$;

create function t.shelf(p_user int) returns jsonb language plpgsql as $$
begin
  perform t.as_user(t.id(p_user));
  return public.get_diary_shelf();
end;
$$;

create function t.yrs(p_user int) returns jsonb language plpgsql as $$
begin
  perform t.as_user(t.id(p_user));
  return public.get_diary_years();
end;
$$;

-- ── 자료 ────────────────────────────────────────────────────
insert into auth.users(id) select t.id(n) from unnest(array[1, 3, 4]) n;
insert into public.profiles(id, name, nickname, tag) select id, 'Test', id::text, '0001' from auth.users;
insert into public.books(id, title, author) values
  (t.id(10), 'B1', '지은이'), (t.id(20), 'B2', null), (t.id(30), 'B3', '지은이'), (t.id(40), 'B4', '지은이'),
  (t.id(50), 'B5', '지은이'), (t.id(60), 'B6', '지은이'), (t.id(70), 'B7', '지은이'),
  (t.id(80), 'C책', '지은이'), (t.id(90), 'D책', '지은이');
insert into public.user_books(id, user_id, book_id, is_finished, finished_at, created_at) values
  (t.id(11), t.id(1), t.id(10), true, '2026-04-02 03:00+00', '2026-01-01 00:00+00'),
  (t.id(21), t.id(1), t.id(20), true, '2026-12-31 15:30+00', '2026-01-02 00:00+00'),
  (t.id(31), t.id(1), t.id(30), true, null, '2026-01-03 00:00+00'),
  (t.id(41), t.id(1), t.id(40), true, null, '2026-01-04 00:00+00'),
  (t.id(51), t.id(1), t.id(50), false, null, '2026-01-05 00:00+00'),
  (t.id(61), t.id(1), t.id(60), false, '2023-06-01 00:00+00', '2026-01-06 00:00+00'),
  (t.id(71), t.id(1), t.id(70), true, '2026-08-01 00:00+00', '2026-01-07 00:00+00');
update public.books set cover_url = 'https://covers.test/b1.jpg' where id = t.id(10);
update public.books set cover_url = 'https://covers.test/b5.jpg' where id = t.id(50);
insert into public.friends(user_id, friend_id, status, accepted_at) values
  (t.id(1), t.id(3), 'accepted', now());
insert into public.entries(id, user_book_id, date, quote, note, is_private) values
  (t.id(1001), t.id(11), '2026-03-01', '공개 문장', null, false),
  (t.id(1002), t.id(11), '2026-03-05', '나만 보기 문장', null, true),
  (t.id(1031), t.id(31), '2025-11-03', null, '생각만', false),
  (t.id(1032), t.id(31), '2026-02-10', '셋째 책 문장', null, false),
  (t.id(1051), t.id(51), '2026-05-01', '읽는 중 문장 1', null, false),
  (t.id(1052), t.id(51), '2026-05-02', '읽는 중 문장 2', null, false),
  (t.id(1053), t.id(51), '2026-05-03', null, '읽는 중 생각', false),
  (t.id(1061), t.id(61), '2026-06-10', '취소한 책 문장', null, false),
  (t.id(1012), t.id(11), '2027-02-03', '이듬해 문장', null, false);
insert into public.book_closings(user_book_id, user_id, body, is_private) values
  (t.id(11), t.id(1), '읽는 내내 숨을 골랐다', true),
  (t.id(71), t.id(1), repeat('가', 400), false);

-- ── 권한 ────────────────────────────────────────────────────
do $$
declare
  fn text;
  v_bad text;
begin
  foreach fn in array array['public.get_diary_years()', 'public.get_diary_year(integer)', 'public.get_diary_shelf()'] loop
    if has_function_privilege('anon', fn, 'execute') then raise exception 'anon must not execute %', fn; end if;
    if not has_function_privilege('authenticated', fn, 'execute') then raise exception 'authenticated must execute %', fn; end if;
  end loop;

  select string_agg(p.proname, ',') into v_bad from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('get_diary_years', 'get_diary_year', 'get_diary_shelf')
    and (not p.prosecdef or not coalesce(p.proconfig, '{}') @> array['search_path=""']);
  if v_bad is not null then raise exception 'must be security definer with empty search_path: %', v_bad; end if;

  perform set_config('request.jwt.claims', '', false);
  perform t.fails('no login years', $q$select public.get_diary_years()$q$, 'Authentication required');
  perform t.fails('no login shelf', $q$select public.get_diary_shelf()$q$, 'Authentication required');
  perform t.fails('no login year', $q$select public.get_diary_year(2026)$q$, 'Authentication required');
end;
$$;

-- ── 해 목록 ─────────────────────────────────────────────────
do $$
begin
  perform t.eq('A years', t.yrs(1), '[2027, 2026, 2025]');
  perform t.eq('C no data', t.yrs(3), '[]');
end;
$$;

-- ── 프로필의 해 목록(권수·문장 수·표지) ─────────────────────
do $$
declare
  v jsonb := t.shelf(1);
begin
  -- 해는 get_diary_years와 같고, 숫자는 그 해의 연표와 같다.
  perform t.eq('shelf years', (select jsonb_agg(x -> 'year') from jsonb_array_elements(v) x), t.yrs(1));
  perform t.eq('shelf 2027', v -> 0, jsonb_build_object('year', 2027, 'bookCount', 1, 'sentenceCount', 1,
    'covers', jsonb_build_array(jsonb_build_object('title', 'B2', 'coverUrl', null))));
  -- 2026: 늦게 놓인 책부터 B7(8월), B1(4월), B3(2월).
  perform t.eq('shelf 2026', v -> 1, jsonb_build_object('year', 2026, 'bookCount', 3, 'sentenceCount', 6,
    'covers', jsonb_build_array(
      jsonb_build_object('title', 'B7', 'coverUrl', null),
      jsonb_build_object('title', 'B1', 'coverUrl', 'https://covers.test/b1.jpg'),
      jsonb_build_object('title', 'B3', 'coverUrl', null))));
  perform t.eq('shelf 2025', v -> 2, '{"year":2025,"bookCount":0,"sentenceCount":0,"covers":[]}');
  perform t.eq('shelf C empty', t.shelf(3), '[]');
end;
$$;

-- 표지는 다섯 권까지만 싣고 권수는 전부 센다.
do $$
declare
  v jsonb;
begin
  insert into public.books(id, title) select t.id(200 + n), 'M' || n from generate_series(1, 6) n;
  insert into public.user_books(id, user_id, book_id, is_finished, finished_at)
    select t.id(300 + n), t.id(4), t.id(200 + n), true, make_timestamptz(2020, 3, n, 12, 0, 0, 'UTC') from generate_series(1, 6) n;
  v := t.shelf(4);
  perform t.eq('shelf cap count', v -> 0 -> 'bookCount', '6');
  perform t.eq('shelf cap covers', (select jsonb_agg(x -> 'title') from jsonb_array_elements(v -> 0 -> 'covers') x),
    '["M6", "M5", "M4", "M3", "M2"]');
  delete from public.user_books where user_id = t.id(4);
  delete from public.books where id in (select t.id(200 + n) from generate_series(1, 6) n);
end;
$$;

-- ── 2026 연표 ───────────────────────────────────────────────
do $$
declare
  v jsonb := t.yr(1, 2026);
  f jsonb := v -> 'finished';
begin
  perform t.eq('2026 finished order', (select jsonb_agg(x ->> 'userBookId') from jsonb_array_elements(f) x),
    jsonb_build_array(t.id(31), t.id(11), t.id(71)));
  perform t.eq('2026 bookCount', v -> 'bookCount', '3');
  perform t.eq('2026 sentenceCount', v -> 'sentenceCount', '6');
  perform t.eq('2026 year', v -> 'year', '2026');

  -- B3: 완료일 없음, 달만(2월). 이 책의 문장은 2026년 기록.
  perform t.eq('B3 finishedOn', f -> 0 -> 'finishedOn', 'null');
  perform t.eq('B3 month', f -> 0 -> 'month', '2');
  perform t.eq('B3 sentence', f -> 0 -> 'sentence', '"셋째 책 문장"');
  perform t.eq('B3 closing', f -> 0 -> 'closing', 'null');
  perform t.eq('B3 closingMore', f -> 0 -> 'closingMore', 'false');
  perform t.eq('B3 title', f -> 0 -> 'title', '"B3"');
  perform t.eq('B3 author', f -> 0 -> 'author', '"지은이"');
  perform t.eq('B3 bookId', f -> 0 -> 'bookId', to_jsonb(t.id(30)));
  perform t.eq('B3 coverUrl', f -> 0 -> 'coverUrl', 'null');
  perform t.eq('B1 coverUrl', f -> 1 -> 'coverUrl', '"https://covers.test/b1.jpg"');

  -- B1: 완독 2026-04-02(KST), 나만 보기 책 후기도 보인다.
  perform t.eq('B1 finishedOn', f -> 1 -> 'finishedOn', '"2026-04-02"');
  perform t.eq('B1 month', f -> 1 -> 'month', '4');
  if f -> 1 -> 'sentence' is null or f -> 1 ->> 'sentence' is null then raise exception 'B1 sentence must exist: %', f -> 1; end if;
  perform t.eq('B1 closing', f -> 1 -> 'closing', '"읽는 내내 숨을 골랐다"');
  perform t.eq('B1 closingMore', f -> 1 -> 'closingMore', 'false');

  -- B7: 책 후기 400자는 300자로 자르고 closingMore.
  perform t.eq('B7 closing length', to_jsonb(char_length(f -> 2 ->> 'closing')), '300');
  perform t.eq('B7 closingMore', f -> 2 -> 'closingMore', 'true');
  perform t.eq('B7 sentence none', f -> 2 -> 'sentence', 'null');

  -- B2(KST 2027-01-01), B4(날짜 없음), B6(완독 취소)는 완독 줄에 없다.
  if exists (select 1 from jsonb_array_elements(f) x where x ->> 'userBookId' in (t.id(21)::text, t.id(41)::text, t.id(61)::text)) then
    raise exception 'B2/B4/B6 must not be in 2026 finished';
  end if;

  -- 읽은 책: B5(2문장), B6(1문장). 마지막 기록 날짜순.
  perform t.eq('2026 reading', v -> 'reading', jsonb_build_array(
    jsonb_build_object('userBookId', t.id(51), 'bookId', t.id(50), 'title', 'B5', 'coverUrl', 'https://covers.test/b5.jpg', 'sentenceCount', 2),
    jsonb_build_object('userBookId', t.id(61), 'bookId', t.id(60), 'title', 'B6', 'coverUrl', null, 'sentenceCount', 1)));
end;
$$;

-- ── 2027, 2025, 2024 ────────────────────────────────────────
do $$
declare
  v jsonb;
begin
  v := t.yr(1, 2027);
  perform t.eq('2027 bookCount', v -> 'bookCount', '1');
  perform t.eq('2027 sentenceCount', v -> 'sentenceCount', '1');
  perform t.eq('2027 B2', v -> 'finished' -> 0, jsonb_build_object(
    'userBookId', t.id(21), 'bookId', t.id(20), 'title', 'B2', 'author', null, 'coverUrl', null,
    'finishedOn', '2027-01-01', 'month', 1, 'sentence', null, 'closing', null, 'closingMore', false));
  -- 판단 6: 2026에 완독한 B1이 2027에 문장을 남겼으면 2027의 읽고 있는 책에 들고, 완독 줄에는 없다.
  perform t.eq('2027 reading', v -> 'reading', jsonb_build_array(
    jsonb_build_object('userBookId', t.id(11), 'bookId', t.id(10), 'title', 'B1', 'coverUrl', 'https://covers.test/b1.jpg', 'sentenceCount', 1)));
  perform t.eq('2027 finished is B2 only', (select jsonb_agg(x ->> 'userBookId') from jsonb_array_elements(v -> 'finished') x),
    jsonb_build_array(t.id(21)));

  v := t.yr(1, 2025);
  perform t.eq('2025 B3 reading', v, jsonb_build_object('year', 2025, 'bookCount', 0, 'sentenceCount', 0,
    'finished', '[]'::jsonb,
    'reading', jsonb_build_array(jsonb_build_object('userBookId', t.id(31), 'bookId', t.id(30), 'title', 'B3', 'coverUrl', null, 'sentenceCount', 0))));

  perform t.eq('2024 empty', t.yr(1, 2024),
    '{"year":2024,"bookCount":0,"sentenceCount":0,"finished":[],"reading":[]}');
end;
$$;

-- ── 남의 자료는 섞이지 않는다 ────────────────────────────────
do $$
declare
  v_before jsonb := t.yr(1, 2026);
begin
  insert into public.user_books(id, user_id, book_id, is_finished, finished_at) values
    (t.id(81), t.id(3), t.id(80), true, '2026-05-05 00:00+00'),
    (t.id(91), t.id(4), t.id(90), true, '2026-05-06 00:00+00');
  insert into public.entries(id, user_book_id, date, quote, note) values
    (t.id(1081), t.id(81), '2026-05-05', '친구 문장', null),
    (t.id(1091), t.id(91), '2026-05-06', '남의 문장', null);
  insert into public.book_closings(user_book_id, user_id, body) values
    (t.id(81), t.id(3), '친구 후기'), (t.id(91), t.id(4), '남의 후기');

  perform t.same('A unchanged', t.yr(1, 2026), v_before);
  perform t.eq('C years', t.yrs(3), '[2026]');
  perform t.eq('C shelf only C', t.shelf(3), '[{"year":2026,"bookCount":1,"sentenceCount":1,"covers":[{"title":"C책","coverUrl":null}]}]');
  perform t.eq('C 2026 only C', (select jsonb_agg(x ->> 'userBookId') from jsonb_array_elements(t.yr(3, 2026) -> 'finished') x),
    jsonb_build_array(t.id(81)));
  if t.yr(4, 2026)::text like '%' || t.id(11)::text || '%' then raise exception 'D must not see A books'; end if;
  perform t.eq('D sentenceCount', t.yr(4, 2026) -> 'sentenceCount', '1');
end;
$$;

-- ── anon: 실행하지 못한다 ────────────────────────────────────
set role anon;
do $$
begin
  perform t.fails('anon years', $q$select public.get_diary_years()$q$, 'permission denied for function get_diary_years');
  perform t.fails('anon shelf', $q$select public.get_diary_shelf()$q$, 'permission denied for function get_diary_shelf');
  perform t.fails('anon year', $q$select public.get_diary_year(2026)$q$, 'permission denied for function get_diary_year');
end;
$$;
reset role;
