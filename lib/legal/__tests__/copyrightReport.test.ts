import { describe, expect, it } from 'vitest';
import {
  noticeEmail,
  parseCopyrightReport,
  REPORT_FORM_OPENS_AT,
  REPORT_MIN_FILL_MS,
  reportFormOpen,
} from '@/lib/legal/copyrightReport';

const base = {
  name: '권리자',
  email: 'owner@example.com',
  workTitle: '어떤 책',
  location: '공유 링크',
  evidence: '등록 번호 1234',
  confirm: true,
  website: '',
  elapsedMs: 60_000,
};

describe('parseCopyrightReport', () => {
  it('필수 칸이 채워지면 받는다(선택 칸은 null)', () => {
    const parsed = parseCopyrightReport(base);
    expect(parsed).toMatchObject({
      ok: true,
      report: { phone: null, workAuthor: null, details: null },
    });
  });

  it('너무 빨리 제출되면 자동 제출로 본다', () => {
    const parsed = parseCopyrightReport({ ...base, elapsedMs: REPORT_MIN_FILL_MS - 1 });
    expect(parsed).toEqual({ ok: false, reason: 'bot' });
  });

  it('잘못된 전자우편과 줄바꿈이 든 이름을 거른다', () => {
    const parsed = parseCopyrightReport({ ...base, email: 'nope', name: 'a\nBcc: x@y.z' });
    expect(parsed).toEqual({ ok: false, reason: 'invalid', fields: ['name', 'email'] });
  });

  it('안내 확인 체크가 없으면 받지 않는다', () => {
    const parsed = parseCopyrightReport({ ...base, confirm: 'true' });
    expect(parsed).toEqual({ ok: false, reason: 'invalid', fields: ['confirm'] });
  });

  it('너무 긴 칸을 거른다', () => {
    const parsed = parseCopyrightReport({ ...base, evidence: 'x'.repeat(2001) });
    expect(parsed).toMatchObject({ ok: false, fields: ['evidence'] });
  });
});

describe('noticeEmail', () => {
  it('건수와 처리 순서만 적고 신고 내용은 넣지 않는다', () => {
    const { subject, text } = noticeEmail(3);
    expect(subject).toBe('[Readiary] 새 저작권 침해 신고 3건');
    expect(text).toContain('copyright_reports');
    expect(text).toContain('3일 안에');
    expect(text).toContain('7일 뒤 14일 안에');
    expect(text).not.toContain('owner@example.com');
  });
});

describe('reportFormOpen', () => {
  it('개인정보처리방침 개정판 시행일 0시(KST)부터 연다', () => {
    expect(REPORT_FORM_OPENS_AT).toBe('2026-12-29T00:00:00+09:00');
    expect(reportFormOpen(Date.parse('2026-12-28T23:59:59+09:00'))).toBe(false);
    expect(reportFormOpen(Date.parse('2026-12-29T00:00:00+09:00'))).toBe(true);
  });
});
