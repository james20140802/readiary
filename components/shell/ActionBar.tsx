import type { ReactNode } from 'react';

/** 떠 있는 바 왼쪽의 되돌아가기·보기 전환 — 밑줄 링크 대신 바 안의 글자 버튼으로 눌림 영역을 둔다 */
export const BAR_TEXT_BUTTON =
  'min-h-11 shrink-0 rounded-full px-3 font-sans text-button-sm font-semibold text-accent transition-[background-color,transform] duration-150 hover:bg-ink/5 active:scale-[0.97] disabled:text-ink-faint motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

/** 탭 바와 같은 재질로 떠 있는 행동 바. 모바일은 탭 바 바로 위, 넓은 화면은 본문 칸 아래에 뜬다 */
export default function ActionBar({
  wide = false,
  children,
}: {
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--app-mobile-nav-height)+8px)] z-20 lg:bottom-6 lg:left-[var(--app-side)] lg:right-0 lg:pl-20 lg:pr-14">
      <div
        className={`bar-material tabbar-glass pointer-events-auto mx-auto flex min-h-[60px] w-full items-center justify-between gap-2 rounded-[32px] py-1.5 pl-2 pr-1.5 ${wide ? 'max-w-[960px]' : 'max-w-[640px]'}`}
      >
        {children}
      </div>
    </div>
  );
}
