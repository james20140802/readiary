-- 계정별 요청 횟수 제한: 책 검색, 친구 찾기, 좋아요·댓글(기록·달의 발췌집), 문장 토론의 발제·답·답글·신고.
-- 사진 글자 읽기(begin_photo_text_read)처럼 DB가 세고 지킨다. 남는 것은 계정 id, 행동 이름, 창 시작 시각, 횟수뿐이다.
-- 지우기: 매일 한국 시간 자정 직후 정기 작업이 purge_rate_limit_counts()로 그날 자정 전에 시작한 창의 행을 모두 지운다
-- (요청이 없어도 지워진다. 예약은 supabase/operations/enable-rate-limit-purge-cron.sql — 마이그레이션은 cron을 예약하지 않는다).
-- take_rate_limit도 부를 때마다 그 사람의 지난 창과 누구의 것이든 이틀 지난 행을 지운다(보조). 클라이언트는 이 표를 읽지도 쓰지도 못한다.
--
-- 창은 두 가지다. burst: 10분(600초) 창, daily: 한국 날짜(자정에 초기화).
-- 좋아요·댓글·토론은 행을 넣는 순간(BEFORE INSERT 트리거)에 센다 — 앱 API를 거치지 않고 PostgREST로 바로 넣어도 같은 한도다.
-- 넘으면 SQLSTATE PT429('rate_limited', hint = 'burst'|'daily', detail = 행동)로 거절한다. PostgREST는 이를 HTTP 429로 돌려준다.
-- 거절된 문장은 트랜잭션째 되돌아가므로 거절된 시도는 세지 않는다.
-- 책 검색·친구 찾기는 DB에 행을 남기지 않으므로 라우트가 take_rate_limit을 먼저 부른다.
begin;

create table public.rate_limit_counts (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_kind text not null check (window_kind in ('burst', 'daily')),
  window_start timestamptz not null,
  count integer not null check (count >= 1),
  primary key (user_id, action, window_kind, window_start)
);
create index rate_limit_counts_window_start_idx on public.rate_limit_counts (window_start);

alter table public.rate_limit_counts enable row level security;
revoke all on public.rate_limit_counts from public, anon, authenticated;
grant all on public.rate_limit_counts to service_role;

-- 행동별 한도 [10분, 하루]. 바꾸려면 이 함수만 다시 만든다. 화면 안내는 lib/api/rateLimit.ts가 같은 이름을 쓴다.
create function public.rate_limit_rule(p_action text, out burst_max integer, out daily_max integer)
language sql immutable set search_path = '' as $$
  select r.burst_max, r.daily_max
  from (values
    ('book_search', 60, 300),
    ('friend_search', 20, 100),
    ('like', 100, 1000),
    ('comment', 30, 300),
    ('debate', 5, 20),
    ('debate_answer', 20, 100),
    ('debate_reply', 30, 200),
    ('debate_report', 10, 30)
  ) as r (action, burst_max, daily_max)
  where r.action = p_action;
$$;

-- 한 번 쓸 수 있으면 세고 'ok', 하루 한도면 'daily', 10분 한도면 'burst'(이때는 세지 않는다).
-- 로그인하지 않은 호출(서비스 롤의 정리 작업 등)은 세지 않고 'ok'다.
create function public.take_rate_limit(p_action text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_burst_max integer;
  v_daily_max integer;
  v_now timestamptz := now();
  v_burst timestamptz := to_timestamp(floor(extract(epoch from v_now) / 600) * 600);
  v_day timestamptz := ((v_now at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
  v_count integer;
begin
  select r.burst_max, r.daily_max into v_burst_max, v_daily_max from public.rate_limit_rule(p_action) r;
  if v_burst_max is null then raise exception 'unknown_rate_limit_action'; end if;
  if v_user is null then return 'ok'; end if;

  -- 같은 사람·같은 행동의 세기를 한 줄로 세운다. 그래야 마지막 남은 10분 한도를 두 요청이 다툴 때
  -- 진 쪽이 하루 횟수만 올리고 거절되는 일이 없다(책 검색·친구 찾기는 거절도 그대로 커밋된다).
  perform pg_advisory_xact_lock(hashtextextended(v_user::text || ':' || p_action, 0));

  -- 이 사람의 지난 창, 그리고 누구의 것이든 이틀 지난 행을 지운다.
  delete from public.rate_limit_counts c
  where c.window_start < v_now - interval '2 days'
     or (c.user_id = v_user and c.action = p_action and (
       (c.window_kind = 'burst' and c.window_start < v_burst)
       or (c.window_kind = 'daily' and c.window_start < v_day)));

  select c.count into v_count from public.rate_limit_counts c
  where c.user_id = v_user and c.action = p_action and c.window_kind = 'daily' and c.window_start = v_day;
  if coalesce(v_count, 0) >= v_daily_max then return 'daily'; end if;

  select c.count into v_count from public.rate_limit_counts c
  where c.user_id = v_user and c.action = p_action and c.window_kind = 'burst' and c.window_start = v_burst;
  if coalesce(v_count, 0) >= v_burst_max then return 'burst'; end if;

  -- 잠금 아래라 위 확인이 정확하지만, 조건부 증가로 한도를 한 번 더 지킨다.
  v_count := null;
  insert into public.rate_limit_counts as c (user_id, action, window_kind, window_start, count)
  values (v_user, p_action, 'daily', v_day, 1)
  on conflict (user_id, action, window_kind, window_start)
    do update set count = c.count + 1 where c.count < v_daily_max
  returning c.count into v_count;
  if v_count is null then return 'daily'; end if;

  v_count := null;
  insert into public.rate_limit_counts as c (user_id, action, window_kind, window_start, count)
  values (v_user, p_action, 'burst', v_burst, 1)
  on conflict (user_id, action, window_kind, window_start)
    do update set count = c.count + 1 where c.count < v_burst_max
  returning c.count into v_count;
  if v_count is null then return 'burst'; end if;

  return 'ok';
end;
$$;

-- 정기 작업이 부르는 정리. 한국 날짜로 오늘 자정 전에 시작한 창(어제까지의 하루 창, 자정 전의 10분 창)과
-- 이미 끝난 10분 창의 행을 지운다. 오늘 세고 있는 하루 창과 지금의 10분 창은 남는다. 지운 행 수를 돌려준다.
-- 매일 자정 직후에 돌면 어떤 행도 하루 남짓을 넘겨 남지 않고, 한 번 빠져도 다음 날 실행이 이틀 안에 지운다.
-- p_now는 계약 시험이 시각을 고정하려고 쓴다. 정기 작업은 인자 없이 부른다.
create function public.purge_rate_limit_counts(p_now timestamptz default now())
returns integer
language plpgsql set search_path = '' as $$
declare
  v_day timestamptz := ((p_now at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
  v_burst timestamptz := to_timestamp(floor(extract(epoch from p_now) / 600) * 600);
  v_deleted integer;
begin
  delete from public.rate_limit_counts c
  where c.window_start < v_day
     or (c.window_kind = 'burst' and c.window_start < v_burst);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- 행을 넣기 전에 센다. 첫 인자는 행동 이름이고, 토론 답 표는 답(parent_id 없음)과 답글을 나눠 센다.
create function public.rate_limit_before_insert()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_action text := tg_argv[0];
  v_result text;
  v_repeat boolean := false;
begin
  -- 이미 있는 행을 다시 넣는 시도(응답을 잃은 댓글 재시도, 같은 좋아요·신고)는 새 행동이 아니다.
  -- 세지 않고 넘겨 고유 제약이 평소처럼 23505로 막게 한다 — 그래야 앱이 이미 남은 댓글을 되찾는다.
  -- 표마다 열이 달라 문장을 나눈다(plpgsql은 실행하는 문장의 열만 확인한다).
  if tg_table_name = 'likes' then
    v_repeat := exists (select 1 from public.likes x
      where x.user_id = new.user_id and x.entry_id = new.entry_id);
  elsif tg_table_name = 'monthly_excerpt_likes' then
    v_repeat := exists (select 1 from public.monthly_excerpt_likes x
      where x.user_id = new.user_id and x.excerpt_id = new.excerpt_id);
  elsif tg_table_name = 'comments' then
    v_repeat := exists (select 1 from public.comments x where x.id = new.id);
  elsif tg_table_name = 'monthly_excerpt_comments' then
    v_repeat := exists (select 1 from public.monthly_excerpt_comments x
      where x.id = new.id
         or (x.user_id = new.user_id and x.client_comment_id = new.client_comment_id));
  elsif tg_table_name = 'debate_reports' then
    v_repeat := exists (select 1 from public.debate_reports x
      where x.reporter_id = new.reporter_id and x.debate_id = new.debate_id
        and x.answer_id is not distinct from new.answer_id);
  end if;
  if v_repeat then return new; end if;

  -- parent_id는 토론 답 표에만 있다. 다른 표에서 읽지 않도록 조건을 나눈다.
  if v_action = 'debate_answer' then
    if new.parent_id is not null then v_action := 'debate_reply'; end if;
  end if;
  v_result := public.take_rate_limit(v_action);
  if v_result <> 'ok' then
    raise exception 'rate_limited' using errcode = 'PT429', detail = v_action, hint = v_result;
  end if;
  return new;
end;
$$;

create trigger likes_rate_limit before insert on public.likes
  for each row execute function public.rate_limit_before_insert('like');
create trigger monthly_excerpt_likes_rate_limit before insert on public.monthly_excerpt_likes
  for each row execute function public.rate_limit_before_insert('like');
create trigger comments_rate_limit before insert on public.comments
  for each row execute function public.rate_limit_before_insert('comment');
create trigger monthly_excerpt_comments_rate_limit before insert on public.monthly_excerpt_comments
  for each row execute function public.rate_limit_before_insert('comment');
create trigger debates_rate_limit before insert on public.debates
  for each row execute function public.rate_limit_before_insert('debate');
create trigger debate_answers_rate_limit before insert on public.debate_answers
  for each row execute function public.rate_limit_before_insert('debate_answer');
create trigger debate_reports_rate_limit before insert on public.debate_reports
  for each row execute function public.rate_limit_before_insert('debate_report');

revoke all on function public.rate_limit_rule(text) from public, anon, authenticated;
revoke all on function public.rate_limit_before_insert() from public, anon, authenticated;
revoke all on function public.purge_rate_limit_counts(timestamptz) from public, anon, authenticated;
grant execute on function public.purge_rate_limit_counts(timestamptz) to service_role;
revoke all on function public.take_rate_limit(text) from public, anon;
grant execute on function public.take_rate_limit(text) to authenticated, service_role;

commit;
