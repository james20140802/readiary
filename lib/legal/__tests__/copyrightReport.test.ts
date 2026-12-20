import { describe, expect, it } from 'vitest';
import { parseCopyrightReport, REPORT_MIN_FILL_MS, reportEmail } from '@/lib/legal/copyrightReport';

const NOW = Date.parse('2026-12-20T12:00:00+09:00');
const base = {
  name: '권리자',
  email: 'owner@example.com',
  workTitle: '어떤 책',
  location: '공유 링크',
  evidence: '등록 번호 1234',
  confirm: true,
  website: '',
  startedAt: NOW - 60_000,
};

describe('parseCopyrightReport', () => {
  it('필수 칸이 채워지면 받는다(선택 칸은 null)', () => {
    const parsed = parseCopyrightReport(base, NOW);
    expect(parsed).toMatchObject({
      ok: true,
      report: { phone: null, workAuthor: null, details: null },
    });
  });

  it('너무 빨리 제출되면 자동 제출로 본다', () => {
    const parsed = parseCopyrightReport({ ...base, startedAt: NOW - REPORT_MIN_FILL_MS + 1 }, NOW);
    expect(parsed).toEqual({ ok: false, reason: 'bot' });
  });

  it('잘못된 전자우편과 줄바꿈이 든 이름을 거른다', () => {
    const parsed = parseCopyrightReport({ ...base, email: 'nope', name: 'a\nBcc: x@y.z' }, NOW);
    expect(parsed).toEqual({ ok: false, reason: 'invalid', fields: ['name', 'email'] });
  });

  it('안내 확인 체크가 없으면 받지 않는다', () => {
    const parsed = parseCopyrightReport({ ...base, confirm: 'true' }, NOW);
    expect(parsed).toEqual({ ok: false, reason: 'invalid', fields: ['confirm'] });
  });

  it('너무 긴 칸을 거른다', () => {
    const parsed = parseCopyrightReport({ ...base, evidence: 'x'.repeat(2001) }, NOW);
    expect(parsed).toMatchObject({ ok: false, fields: ['evidence'] });
  });
});

describe('reportEmail', () => {
  it('제목에 줄바꿈이 들어가지 않고 처리 기한을 적는다', () => {
    const parsed = parseCopyrightReport(base, NOW);
    if (!parsed.ok) throw new Error('unexpected');
    const { subject, text } = reportEmail(
      { ...parsed.report, workTitle: '책\r\n제목' },
      new Date(NOW)
    );
    expect(subject).not.toMatch(/[\r\n]/);
    expect(text).toContain('3일 안에');
    expect(text).toContain('7일 뒤 14일 안에');
  });
});
