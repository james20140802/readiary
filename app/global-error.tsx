'use client';

import './globals.css';
import Button from '@/components/ui/Button';
import { maruBuri, pretendard } from './fonts';

/**
 * 루트 레이아웃까지 그리지 못했을 때의 마지막 화면 — 레이아웃을 통째로 대신하므로 html·body를 직접 그린다.
 * 상단 바·탭 바가 없는 맨 종이 위에 없는 주소 화면과 같은 문법으로 놓고, 화면 전체를 새로 불러오게 한다.
 */
export default function GlobalError() {
  return (
    <html lang="ko" className={`${maruBuri.variable} ${pretendard.variable}`}>
      <body className="bg-paper text-ink">
        <title>Readiary를 펼치지 못했어요</title>
        <main
          role="alert"
          className="mx-auto w-full max-w-[640px] px-6 pb-10 pt-[calc(8vh+env(safe-area-inset-top))] lg:pt-[12vh]"
        >
          <h1 className="font-sans text-page-title text-ink lg:text-page-title-lg">
            Readiary를 펼치지 못했어요
          </h1>
          <p className="mt-3 break-keep font-serif text-note text-ink-sub">
            잠시 연결이 고르지 않았거나, 새 버전으로 바뀌는 중일 수 있어요. 새로 고치면 다시 열려요.
          </p>
          <Button className="mt-7" onClick={() => window.location.reload()}>
            새로 고침
          </Button>
        </main>
      </body>
    </html>
  );
}
