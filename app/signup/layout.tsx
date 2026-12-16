import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/site';

/** 둘째 장(/signup/email)도 이 제목과 기준 주소를 따른다 — 검색에는 첫 장 하나만 올린다 */
export const metadata: Metadata = pageMetadata({
  title: '가입하기 | Readiary',
  description: '메일 주소나 Google 계정 하나로 문장을 모으기 시작해요.',
  path: '/signup',
});

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
