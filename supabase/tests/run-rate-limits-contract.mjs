// Isolated, in-memory Postgres only. No Supabase credentials or remote connections.
// 빈 DB에 Supabase 스텁과 저장소 마이그레이션 전체를 적용한 뒤, 계정별 요청 횟수 제한 계약 SQL을 실행한다.
// SQL 안의 raise exception이 실패다.
// 이어서 정기 정리 운영 SQL(supabase/operations/enable-rate-limit-purge-cron.sql)을 pg_cron 스텁 위에서
// 두 번 실행해, 다시 실행해도 작업이 하나뿐이고 예약된 명령이 실제로 지난 창을 지우는지 본다.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { applyMigrationChain } from './lib/apply-migration-chain.mjs';

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');

const file = fileURLToPath(new URL('./rate_limits_contract.sql', import.meta.url));
const cronFile = fileURLToPath(
  new URL('../operations/enable-rate-limit-purge-cron.sql', import.meta.url)
);

// pg_cron의 cron.job·schedule·unschedule만 흉내 낸다(PGlite에는 pg_cron이 없다).
const cronStub = `
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null);
create function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (p_name, p_schedule, p_command) returning jobid;
$$;
create function cron.unschedule(p_jobid bigint) returns boolean language sql as $$
  delete from cron.job where jobid = p_jobid returning true;
$$;
`;

function assert(label, ok) {
  if (!ok) throw new Error(label);
}

const db = new PGlite();
let step = 'rate_limits_contract.sql';
try {
  await applyMigrationChain(db);
  await db.exec(await readFile(file, 'utf8'));
  console.warn('통과: rate_limits_contract.sql');

  step = 'enable-rate-limit-purge-cron.sql';
  const cronSql = await readFile(cronFile, 'utf8');
  await db.exec(cronStub);
  await db.exec(cronSql);
  await db.exec(cronSql);
  const { rows: jobs } = await db.query(
    `select schedule, command from cron.job where jobname = 'readiary-rate-limit-purge'`
  );
  assert(`정기 작업이 하나여야 한다: ${jobs.length}`, jobs.length === 1);
  assert(`매일 UTC 15:07(KST 00:07): ${jobs[0].schedule}`, jobs[0].schedule === '7 15 * * *');

  // 예약된 명령을 그대로 실행한다: 어제 창은 지우고 오늘 창은 남긴다.
  await db.exec(`
    delete from public.rate_limit_counts;
    insert into auth.users (id) values ('00000000-0000-4000-8000-000000000009') on conflict do nothing;
    insert into public.rate_limit_counts (user_id, action, window_kind, window_start, count) values
      ('00000000-0000-4000-8000-000000000009', 'like', 'daily',
        ((now() at time zone 'Asia/Seoul')::date - 1)::timestamp at time zone 'Asia/Seoul', 1),
      ('00000000-0000-4000-8000-000000000009', 'like', 'daily',
        ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul', 1);
  `);
  await db.exec(jobs[0].command);
  const { rows: left } = await db.query(
    `select (window_start = ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul') as today
     from public.rate_limit_counts`
  );
  assert(
    `예약된 명령은 어제 창만 지운다: ${JSON.stringify(left)}`,
    left.length === 1 && left[0].today === true
  );
  console.warn('통과: enable-rate-limit-purge-cron.sql');
} catch (error) {
  console.error(
    `실패: ${step}: ${error.message}`,
    error.detail ?? '',
    error.code ?? '',
    error.where ?? ''
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
