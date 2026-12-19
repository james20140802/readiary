import { describe, expect, it } from 'vitest';
import { splitLegalBlocks } from '@/lib/legal/blocks';
import { copyrightAgent, copyrightAgentComplete, copyrightNotice } from '@/lib/legal/copyright';

const FULL = {
  NEXT_PUBLIC_SUPPORT_EMAIL: 'help@example.com',
  NEXT_PUBLIC_COPYRIGHT_AGENT_PHONE: '050-0000-0000',
  NEXT_PUBLIC_COPYRIGHT_AGENT_ADDRESS: '서울특별시 어딘가 1',
} as unknown as NodeJS.ProcessEnv;

describe('저작권 침해 신고 안내 — 수령인 공지(저작권법 제103조 제4항, 시행령 제44조)', () => {
  it('성명·소속·전자우편·전화·팩스·주소를 모두 적는다', () => {
    const text = copyrightNotice(copyrightAgent(FULL));
    for (const label of [
      '성명: 김상협',
      '소속:',
      '전자우편: help@example.com',
      '전화번호: 050-0000-0000',
      '팩스번호: 없음',
      '우편 주소: 서울특별시 어딘가 1',
    ]) {
      expect(text).toContain(label);
    }
    expect(copyrightAgentComplete(copyrightAgent(FULL))).toBe(true);
  });

  it('운영 env가 비면 "준비 중"으로 보이고 미완성으로 판단한다', () => {
    const agent = copyrightAgent({} as NodeJS.ProcessEnv);
    expect(copyrightNotice(agent)).toContain('전화번호: 준비 중');
    expect(copyrightAgentComplete(agent)).toBe(false);
  });

  it('시행령의 기한(통보 3일, 재개 요구 30일, 재개 7~14일)을 적는다', () => {
    const text = copyrightNotice(copyrightAgent(FULL));
    expect(text).toContain('3일 안에');
    expect(text).toContain('30일 안에');
    expect(text).toContain('7일이 지난 뒤 14일 안에');
  });

  it('조문 제목으로 나뉘어 공개 문서 화면에 그려진다', () => {
    const headings = splitLegalBlocks(copyrightNotice(copyrightAgent(FULL)))
      .map((b) => b.heading)
      .filter(Boolean);
    expect(headings).toEqual([
      '제1조 (신고를 받는 사람)',
      '제2조 (중단을 요청하는 방법)',
      '제3조 (처리 절차)',
      '제4조 (반복되는 침해)',
      '제5조 (그 밖의 문의)',
    ]);
  });
});
