'use client';

import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';

/**
 * 앱 밖 화면(첫 화면·로그인·가입·공유 문장 등)을 그리다 실패했을 때 — 없는 주소 화면과 같은 도구 화면 문법.
 * 로그인 뒤의 화면은 app/(app)/error.tsx가 먼저 받는다. 루트 레이아웃의 <main> 안에 그려지므로 main을 중첩하지 않는다.
 */
export default function RootError({ reset }: { reset: () => void }) {
  const router = useRouter();

  // 서버 컴포넌트 오류는 reset만으로는 같은 실패 결과를 다시 그린다. 새로 불러온 뒤 다시 그린다.
  const retry = () => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <div role="alert" className="mx-auto w-full max-w-[640px] pb-10 pt-[8vh] lg:pt-[12vh]">
      <h1 className="font-sans text-page-title text-ink lg:text-page-title-lg">
        이 쪽을 펼치지 못했어요
      </h1>
      <p className="mt-3 break-keep font-serif text-note text-ink-sub">
        잠시 연결이 고르지 않았어요. 다시 시도해도 그대로면 화면을 새로 고쳐 주세요.
      </p>
      <Button className="mt-7" onClick={retry}>
        다시 시도
      </Button>
    </div>
  );
}
