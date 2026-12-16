import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';

export const metadata: Metadata = { title: '새 비밀번호 설정 | Readiary', robots: NO_INDEX };

export default function UpdatePasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
