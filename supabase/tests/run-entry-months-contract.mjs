// Local PostgreSQL only: no network, credentials, or persistent database writes.
// 빈 DB에 저장소 마이그레이션 전체를 적용한 뒤 달 후보 계약 SQL을 실행한다.
import { readFile } from 'node:fs/promises';
import { applyMigrationChain } from './lib/apply-migration-chain.mjs';

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');
const db = new PGlite();
const root = new URL('../', import.meta.url);
try {
  await applyMigrationChain(db);
  await db.exec(await readFile(new URL('tests/entry_months_contract.sql', root), 'utf8'));
  process.stdout.write(
    'PASS: entry months count only the caller’s own entries by entry date and closings by KST month\n'
  );
} catch (error) {
  console.error(error.message, error.code, error.where ?? '');
  process.exitCode = 1;
} finally {
  await db.close();
}
