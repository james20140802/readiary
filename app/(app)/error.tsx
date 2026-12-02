'use client';

import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';

export default function ProtectedError({ reset }: { reset: () => void }) {
  const router = useRouter();

  // 서버 컴포넌트 오류는 reset만으로는 같은 실패 결과를 다시 그린다. 새로 불러온 뒤 다시 그린다.
  const retry = () => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-card p-6" role="alert">
      <h1 className="text-section-title">화면을 불러오지 못했습니다</h1>
      <p className="text-body-sm text-ink-sub">잠시 후 다시 시도해 주세요.</p>
      <Button onClick={retry}>다시 시도</Button>
    </section>
  );
}
