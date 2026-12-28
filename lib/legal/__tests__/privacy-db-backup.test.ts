import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DB_BACKUP_PRIVACY_ANNOUNCED,
  DB_BACKUP_PRIVACY_EFFECTIVE,
  DB_BACKUP_START_AT,
  PRIVACY_NOTICE_REVISION,
  PRIVACY_POLICY,
} from '@/lib/legal/texts';

function article(text: string, n: number): string {
  return text.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}

function kstMidnight(label: string): number {
  const [, y, m, d] = label.match(/(\d+)년 (\d+)월 (\d+)일/)!;
  return Date.parse(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T00:00:00+09:00`);
}

const workflow = readFileSync(join(process.cwd(), '.github/workflows/db-backup.yml'), 'utf8');

describe('데이터베이스 백업 — 처리방침과 워크플로가 같은 것을 말한다', () => {
  it('제5조 제9호: GitHub에 암호화해 7일 보관한다고 적는다', () => {
    const art5 = article(PRIVACY_POLICY, 5);
    expect(art5).toContain('9. GitHub, Inc.(미국');
    expect(art5).toContain('운영자만 가진 키로 암호화');
    expect(art5).toContain('만든 날부터 7일이 지나면 지웁니다');
    expect(art5).toContain('1~4호의 서비스 제공 부분과 9호의 백업');
  });

  it('제3조 제1항: 백업 사본을 7일 뒤 지우고 복구할 때 삭제를 다시 반영한다', () => {
    const art3 = article(PRIVACY_POLICY, 3);
    expect(art3).toContain('데이터베이스 백업 사본은 만든 날부터 7일이 지나면 지우며(제5조 제9호)');
    expect(art3).not.toContain('사업자의 백업 보관 주기');
    // 백업보다 삭제 기록(30일)이 오래 남아야 복구 뒤 삭제를 다시 반영할 수 있다
    expect(art3).toContain('회원 식별번호와 삭제 시각만 30일 동안 보관');
  });

  it('개정 안내에 백업 한 줄이 백업의 공고일·시행일과 함께 실린다', () => {
    const line = PRIVACY_NOTICE_REVISION.changes.find((c) => c.includes('제5조 제9호'));
    expect(line).toContain(`${DB_BACKUP_PRIVACY_EFFECTIVE}부터`);
    expect(line).toContain(`${DB_BACKUP_PRIVACY_ANNOUNCED} 공고`);
  });

  it('백업 부분은 따로 공고하고 7일 뒤 시행하며, 부칙이 두 날짜를 밝힌다(방침 제11조)', () => {
    expect(
      kstMidnight(DB_BACKUP_PRIVACY_EFFECTIVE) - kstMidnight(DB_BACKUP_PRIVACY_ANNOUNCED)
    ).toBe(7 * 86_400_000);
    expect(PRIVACY_POLICY.split('부칙\n')[1]).toContain(
      `${DB_BACKUP_PRIVACY_ANNOUNCED} 공고하며 ${DB_BACKUP_PRIVACY_EFFECTIVE}부터 시행합니다. 그 전에는 이 백업을 만들지 않습니다.`
    );
  });

  it('백업은 백업 부분의 시행일 0시(KST)에 시작하고, 워크플로의 시작 시각도 같다', () => {
    expect(Date.parse(DB_BACKUP_START_AT)).toBe(kstMidnight(DB_BACKUP_PRIVACY_EFFECTIVE));
    expect(workflow).toContain(`BACKUP_START_AT: '${DB_BACKUP_START_AT}'`);
  });

  it('워크플로는 암호화한 파일만 7일 보관한다', () => {
    expect(workflow).toContain('retention-days: 7');
    expect(workflow).toMatch(/path: .*\*\.age/);
    expect(workflow).toContain('age -r "$RECIPIENT"');
    expect(workflow).toContain('shred -u');
  });
});
