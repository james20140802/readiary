-- 기록 꺼내기 '한 달' 시트의 달 후보에 덮으며를 더한다.
-- 그달에 기록 없이 덮으며만 남겼어도 그달을 고를 수 있게, 덮으며를 처음 남긴 달(created_at, KST)도 센다.
-- 한 달 꺼내기 본문(/api/export?month=)이 덮으며를 같은 기준(그달 KST에 처음 남긴 글)으로 싣는다.
-- 반환 열이 늘어 create or replace로는 바꿀 수 없어 한 트랜잭션 안에서 지우고 다시 만든다.
-- 옛 코드는 month·entry_count만 읽으므로 이 마이그레이션을 먼저 적용해도 안전하다.
begin;

drop function public.get_entry_months();

create function public.get_entry_months()
returns table (month text, entry_count integer, closing_count integer)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  return query
    with entry_months as (
      select to_char(e.date, 'YYYY-MM') as month, count(*)::integer as n
      from public.entries e
      join public.user_books ub on ub.id = e.user_book_id
      where ub.user_id = (select auth.uid())
      group by 1
    ), closing_months as (
      select to_char(c.created_at at time zone 'Asia/Seoul', 'YYYY-MM') as month, count(*)::integer as n
      from public.book_closings c
      where c.user_id = (select auth.uid())
      group by 1
    )
    select coalesce(em.month, cm.month), coalesce(em.n, 0), coalesce(cm.n, 0)
    from entry_months em
    full join closing_months cm on cm.month = em.month
    order by 1 desc;
end;
$$;

revoke all on function public.get_entry_months() from public, anon;
grant execute on function public.get_entry_months() to authenticated;

commit;
