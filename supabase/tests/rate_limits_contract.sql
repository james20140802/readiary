-- 계정별 요청 횟수 제한 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.
-- A(…001)와 B(…002) 두 계정. 횟수는 jwt claims로 사람을 바꿔 세고, 표는 소유자 권한으로 들여다본다.

create schema t;
grant usage on schema t to authenticated, anon;

create function t.id(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;

create function t.as_user(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', t.id(p_n), 'role', 'authenticated')::text, false);
$$;

create function t.as_nobody() returns void language sql as $$
  select set_config('request.jwt.claims', '', false);
$$;

create function t.eq(p_label text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception '%: got % want %', p_label, p_got, p_want;
  end if;
end;
$$;

-- p_sql이 횟수 제한(PT429)으로 거절돼야 한다. 힌트(burst|daily)와 행동 이름까지 본다.
create function t.limited(p_label text, p_sql text, p_hint text, p_action text) returns void language plpgsql as $$
declare v_state text; v_hint text; v_detail text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_hint = pg_exception_hint, v_detail = pg_exception_detail;
    if v_state <> 'PT429' or v_hint <> p_hint or v_detail <> p_action then
      raise exception '%: failed with % % %, want PT429 % %', p_label, v_state, v_hint, v_detail, p_hint, p_action;
    end if;
    return;
  end;
  raise exception '%: should have been rate limited', p_label;
end;
$$;

-- p_sql이 실패하더라도 횟수 제한 때문이 아니어야 한다(트리거를 지나 다른 제약에서 멈추는 것은 괜찮다).
create function t.not_limited(p_label text, p_sql text) returns void language plpgsql as $$
declare v_state text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    if v_state = 'PT429' then raise exception '%: should not be rate limited', p_label; end if;
  end;
end;
$$;

create function t.count(p_user int, p_action text, p_kind text) returns text language sql as $$
  select coalesce(sum(count), 0)::text from public.rate_limit_counts
  where user_id = t.id(p_user) and action = p_action and window_kind = p_kind;
$$;

insert into auth.users(id) values (t.id(1)), (t.id(2));

-- ── 10분에 60번까지 책 검색, 넘으면 burst이고 세지 않는다 ─────────
select t.as_user(1);
do $$
declare i int;
begin
  for i in 1..60 loop
    perform t.eq('책 검색 ' || i, public.take_rate_limit('book_search'), 'ok');
  end loop;
end $$;
select t.eq('61번째 책 검색', public.take_rate_limit('book_search'), 'burst');
select t.eq('10분 창은 한도에서 멈춘다', t.count(1, 'book_search', 'burst'), '60');
select t.eq('거절된 요청은 하루 횟수에도 세지 않는다', t.count(1, 'book_search', 'daily'), '60');

-- 다른 사람과 다른 행동은 따로 센다
select t.as_user(2);
select t.eq('B의 책 검색', public.take_rate_limit('book_search'), 'ok');
select t.as_user(1);
select t.eq('A의 친구 찾기', public.take_rate_limit('friend_search'), 'ok');

-- ── 하루 한도는 10분 창이 바뀌어도 남는다 ─────────────────────
update public.rate_limit_counts set count = 100
where user_id = t.id(1) and action = 'friend_search' and window_kind = 'daily';
delete from public.rate_limit_counts where user_id = t.id(1) and action = 'friend_search' and window_kind = 'burst';
select t.eq('하루 100번 뒤 친구 찾기', public.take_rate_limit('friend_search'), 'daily');

-- ── 지난 창은 지운다 ────────────────────────────────────────
insert into public.rate_limit_counts (user_id, action, window_kind, window_start, count) values
  (t.id(1), 'comment', 'burst', now() - interval '20 minutes', 30),
  (t.id(1), 'comment', 'daily', now() - interval '30 hours', 300),
  (t.id(2), 'like', 'burst', now() - interval '3 days', 5);
select t.eq('지난 창의 한도는 새 창에 넘어오지 않는다', public.take_rate_limit('comment'), 'ok');
select t.eq('이 사람의 지난 10분 창은 지운다',
  (select count(*)::text from public.rate_limit_counts
   where user_id = t.id(1) and action = 'comment' and window_kind = 'burst'
     and window_start < now() - interval '15 minutes'), '0');
select t.eq('이 사람의 지난 하루 창은 지운다',
  (select count(*)::text from public.rate_limit_counts
   where user_id = t.id(1) and action = 'comment' and window_kind = 'daily'
     and window_start < now() - interval '25 hours'), '0');
select t.eq('누구의 것이든 이틀 지난 행은 지운다',
  (select count(*)::text from public.rate_limit_counts where window_start < now() - interval '2 days'), '0');

-- ── 로그인하지 않은 호출은 세지 않고, 모르는 행동은 거절한다 ─────
select t.as_nobody();
select t.eq('세션 없는 호출', public.take_rate_limit('like'), 'ok');
select t.eq('세션 없는 호출은 행을 남기지 않는다',
  (select count(*)::text from public.rate_limit_counts where action = 'like' and window_start > now() - interval '1 day'), '0');
select t.as_user(1);
do $$
begin
  perform public.take_rate_limit('unknown');
  raise exception '모르는 행동: should have failed';
exception when others then
  if sqlerrm <> 'unknown_rate_limit_action' then raise; end if;
end $$;

-- ── 넣는 순간 센다: 좋아요·댓글·토론 표의 트리거 ───────────────
-- 한도를 채워 두고 넣으면 다른 제약보다 먼저 PT429로 거절된다.
create function t.fill(p_user int, p_action text, p_kind text) returns void language plpgsql as $$
declare v_max int;
begin
  select case when p_kind = 'burst' then burst_max else daily_max end into v_max from public.rate_limit_rule(p_action);
  perform public.take_rate_limit(p_action); -- 창 행을 만든다
  update public.rate_limit_counts set count = v_max
  where user_id = t.id(p_user) and action = p_action and window_kind = p_kind;
end;
$$;

select t.as_user(2);
select t.fill(2, 'like', 'burst');
select t.limited('기록 좋아요',
  format('insert into public.likes (user_id, entry_id) values (%L, gen_random_uuid())', t.id(2)), 'burst', 'like');
select t.limited('발췌집 좋아요는 같은 좋아요 횟수',
  format('insert into public.monthly_excerpt_likes (user_id, excerpt_id) values (%L, gen_random_uuid())', t.id(2)), 'burst', 'like');
select t.eq('거절된 좋아요는 세지 않는다', t.count(2, 'like', 'burst'), '100');

select t.fill(2, 'comment', 'daily');
select t.limited('기록 댓글',
  format('insert into public.comments (user_id, entry_id, content) values (%L, gen_random_uuid(), %L)', t.id(2), '글'), 'daily', 'comment');
select t.limited('발췌집 댓글은 같은 댓글 횟수',
  format('insert into public.monthly_excerpt_comments (user_id, excerpt_id, content) values (%L, gen_random_uuid(), %L)', t.id(2), '글'), 'daily', 'comment');

select t.fill(2, 'debate', 'burst');
select t.limited('발제',
  format('insert into public.debates (user_id, source_entry_id, quote, book_title, question) values (%L, gen_random_uuid(), %L, %L, %L)', t.id(2), '문장', '책', '질문'),
  'burst', 'debate');

-- 답글이 가득 차도 답은 따로 센다
select t.fill(2, 'debate_reply', 'burst');
select t.limited('답글',
  format('insert into public.debate_answers (debate_id, user_id, parent_id, body) values (gen_random_uuid(), %L, gen_random_uuid(), %L)', t.id(2), '글'),
  'burst', 'debate_reply');
select t.not_limited('답은 답글과 따로 센다',
  format('insert into public.debate_answers (debate_id, user_id, stance, body) values (gen_random_uuid(), %L, %L, %L)', t.id(2), 'agree', '글'));

select t.fill(2, 'debate_report', 'daily');
select t.limited('신고',
  format('insert into public.debate_reports (reporter_id, debate_id, reason) values (%L, gen_random_uuid(), %L)', t.id(2), 'spam'),
  'daily', 'debate_report');

-- ── 이미 있는 행을 다시 넣는 시도는 세지 않고 고유 제약(23505)에 맡긴다 ──────
-- 마지막 허용 댓글이 저장된 뒤 응답을 잃고 다시 보내면 429가 아니라 23505가 나와야
-- 앱이 이미 남은 댓글을 되찾는다. 기존 행은 외래키를 건너뛰고 심어 둔다(대상 행은 이 시험과 무관하다).
create function t.state(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;

set session_replication_role = replica;
insert into public.likes (user_id, entry_id) values (t.id(2), t.id(301));
insert into public.monthly_excerpt_likes (user_id, excerpt_id) values (t.id(2), t.id(302));
insert into public.comments (id, user_id, entry_id, content) values (t.id(303), t.id(2), t.id(301), '글');
insert into public.monthly_excerpt_comments (id, user_id, excerpt_id, content, client_comment_id)
  values (t.id(304), t.id(2), t.id(302), '글', t.id(305));
insert into public.debate_reports (reporter_id, debate_id, reason) values (t.id(2), t.id(306), 'spam');
set session_replication_role = origin;

-- 좋아요(10분)·댓글(하루)·신고(하루) 한도가 가득 찬 B
select t.as_user(2);
select t.eq('같은 좋아요 다시',
  t.state(format('insert into public.likes (user_id, entry_id) values (%L, %L)', t.id(2), t.id(301))), '23505');
select t.eq('같은 발췌집 좋아요 다시',
  t.state(format('insert into public.monthly_excerpt_likes (user_id, excerpt_id) values (%L, %L)', t.id(2), t.id(302))), '23505');
select t.eq('응답을 잃은 댓글 재시도',
  t.state(format('insert into public.comments (id, user_id, entry_id, content) values (%L, %L, %L, %L)', t.id(303), t.id(2), t.id(301), '글')), '23505');
select t.eq('응답을 잃은 발췌집 댓글 재시도(같은 id)',
  t.state(format('insert into public.monthly_excerpt_comments (id, user_id, excerpt_id, content) values (%L, %L, %L, %L)', t.id(304), t.id(2), t.id(302), '글')), '23505');
select t.eq('응답을 잃은 발췌집 댓글 재시도(같은 요청 번호)',
  t.state(format('insert into public.monthly_excerpt_comments (user_id, excerpt_id, content, client_comment_id) values (%L, %L, %L, %L)', t.id(2), t.id(302), '글', t.id(305))), '23505');
select t.eq('같은 신고 다시',
  t.state(format('insert into public.debate_reports (reporter_id, debate_id, reason) values (%L, %L, %L)', t.id(2), t.id(306), 'spam')), '23505');
select t.eq('다시 넣기는 좋아요 횟수를 늘리지 않는다', t.count(2, 'like', 'burst'), '100');
select t.eq('다시 넣기는 댓글 횟수를 늘리지 않는다', t.count(2, 'comment', 'daily'), '300');
select t.eq('다시 넣기는 신고 횟수를 늘리지 않는다', t.count(2, 'debate_report', 'daily'), '30');
-- 새 댓글은 여전히 막힌다
select t.limited('새 댓글',
  format('insert into public.comments (user_id, entry_id, content) values (%L, %L, %L)', t.id(2), t.id(301), '새 글'), 'daily', 'comment');

-- 세션 없는 쓰기(서비스 롤의 작업)는 트리거가 세지 않는다
select t.as_nobody();
select t.not_limited('세션 없는 좋아요',
  format('insert into public.likes (user_id, entry_id) values (%L, gen_random_uuid())', t.id(2)));

-- ── 클라이언트는 표와 규칙을 볼 수 없고, 세는 RPC만 부를 수 있다 ─────
select t.as_user(1);
set role authenticated;
do $$
begin
  perform 1 from public.rate_limit_counts;
  raise exception '횟수 표 읽기: should have failed';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform public.rate_limit_rule('like');
  raise exception '규칙 함수: should have failed';
exception when insufficient_privilege then null;
end $$;
select t.eq('로그인한 사람은 세는 RPC를 부를 수 있다', public.take_rate_limit('book_search'), 'burst');
reset role;
set role anon;
do $$
begin
  perform public.take_rate_limit('book_search');
  raise exception 'anon RPC: should have failed';
exception when insufficient_privilege then null;
end $$;
reset role;

-- ── 요청이 없어도 정기 정리가 지난 창을 지우고, 오늘 세는 행은 남긴다 ─────
-- 시각을 고정한다: 2027-01-10 14:23 KST. 오늘 자정은 00:00 KST, 지금의 10분 창은 14:20 KST에 시작했다.
-- 앞의 시험이 남긴 행을 비우고, take_rate_limit은 부르지 않는다.
select t.as_nobody();
delete from public.rate_limit_counts;
insert into public.rate_limit_counts (user_id, action, window_kind, window_start, count) values
  (t.id(1), 'comment', 'daily', '2027-01-09 00:00+09', 12),  -- 어제의 하루 창: 지운다
  (t.id(2), 'like', 'daily', '2027-01-08 00:00+09', 3),      -- 그저께, 다시 오지 않은 사람: 지운다
  (t.id(1), 'comment', 'burst', '2027-01-09 23:50+09', 4),   -- 자정 전에 시작한 10분 창: 지운다
  (t.id(1), 'comment', 'burst', '2027-01-10 14:10+09', 2),   -- 오늘 끝난 10분 창: 지운다
  (t.id(1), 'comment', 'daily', '2027-01-10 00:00+09', 6),   -- 오늘 세는 하루 창: 남는다
  (t.id(1), 'comment', 'burst', '2027-01-10 14:20+09', 1),   -- 지금의 10분 창: 남는다
  (t.id(2), 'like', 'daily', '2027-01-10 00:00+09', 9);      -- 다른 사람의 오늘: 남는다
select t.eq('정기 정리는 지난 창 4줄을 지운다',
  public.purge_rate_limit_counts('2027-01-10 14:23+09')::text, '4');
select t.eq('남은 줄은 오늘 세는 창뿐이다',
  (select string_agg(user_id::text || ':' || action || ':' || window_kind || ':' || count, ',' order by user_id, action, window_kind)
   from public.rate_limit_counts),
  t.id(1) || ':comment:burst:1,' || t.id(1) || ':comment:daily:6,' || t.id(2) || ':like:daily:9');
select t.eq('같은 시각에 다시 돌아도 지우는 것이 없다',
  public.purge_rate_limit_counts('2027-01-10 14:23+09')::text, '0');
-- 자정 직후(00:07 KST)의 실행은 어제 하루 창을 모두 지운다
select t.eq('다음 날 자정 직후 실행은 전날 창을 모두 지운다',
  public.purge_rate_limit_counts('2027-01-11 00:07+09')::text, '3');

-- 인자 없이(정기 작업처럼) 불러도 지금 세는 행은 남는다
select t.as_user(1);
select t.eq('지금 책 검색', public.take_rate_limit('book_search'), 'ok');
select t.as_nobody();
insert into public.rate_limit_counts (user_id, action, window_kind, window_start, count)
  values (t.id(2), 'like', 'daily', now() - interval '3 days', 1);
select public.purge_rate_limit_counts();
select t.eq('인자 없는 정리는 사흘 전 행을 지운다',
  (select count(*)::text from public.rate_limit_counts where window_start < now() - interval '2 days'), '0');
select t.eq('오늘 센 책 검색은 남는다', t.count(1, 'book_search', 'daily'), '1');

-- 정리 함수는 클라이언트가 부를 수 없다
set role authenticated;
do $$
begin
  perform public.purge_rate_limit_counts();
  raise exception '클라이언트 정리 호출: should have failed';
exception when insufficient_privilege then null;
end $$;
reset role;
set role anon;
do $$
begin
  perform public.purge_rate_limit_counts();
  raise exception 'anon 정리 호출: should have failed';
exception when insufficient_privilege then null;
end $$;
reset role;
