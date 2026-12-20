// Isolated, in-memory Postgres only. No Supabase credentials or remote connections.
// 빈 DB에 마이그레이션 전체를 적용한 뒤, 저작권 신고 하루 한도 계약 SQL을 실행한다.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { applyMigrationChain } from './lib/apply-migration-chain.mjs';

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');

const file = fileURLToPath(new URL('./copyright_report_quota_contract.sql', import.meta.url));
const db = new PGlite();
try {
  await applyMigrationChain(db);
  await db.exec(await readFile(file, 'utf8'));
  console.warn('통과: copyright_report_quota_contract.sql');
} catch (error) {
  console.error(
    `실패: copyright_report_quota_contract.sql: ${error.message}`,
    error.detail ?? '',
    error.code ?? '',
    error.where ?? ''
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
