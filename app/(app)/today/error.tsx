'use client';

import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import TodayError from '@/components/today/TodayError';

export default function Error({ reset }: { reset: () => void }) {
  const router = useRouter();

  return (
    <TodayError
      onRetry={() => {
        startTransition(() => {
          router.refresh();
          reset();
        });
      }}
    />
  );
}
