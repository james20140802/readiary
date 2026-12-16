import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';

export const metadata: Metadata = { title: '비밀번호 재설정 | Readiary', robots: NO_INDEX };

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
