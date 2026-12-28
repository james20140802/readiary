'use client';

import { Fragment, useCallback, useEffect, useRef } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMediaQuery } from 'react-responsive';
import { EASE_DRAWER, EASE_OUT } from '@/lib/motion';
import InertBackground from '@/components/ui/InertBackground';
import SheetArea from '@/components/ui/SheetArea';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** 있으면 머리줄(제목 + 닫기)을 그린다. 없으면 손잡이와 몸만 */
  title?: string;
  closeLabel?: string;
  /** 머리줄 제목이 없을 때 대화상자 이름으로 읽힌다 */
  ariaLabel?: string;
  /** 닫히는 움직임까지 끝난 뒤 — 배경 inert와 초점 되돌리기가 풀린 다음이다 */
  onAfterClose?: () => void;
  children: React.ReactNode;
}

/**
 * 간지 시트 — 모바일은 아래에서 올라오는 시트, lg 이상은 가운데 창.
 * 껍데기는 EntryEditSheet와 같은 공식 패턴: `static` Dialog를 AnimatePresence 안에 둬서
 * 포커스 가두기·Esc·바깥 클릭·배경 inert는 Headless UI가, 들어오고 나가는 움직임은 framer가 맡는다.
 */
export default function Sheet({
  open,
  onClose,
  title,
  closeLabel = '닫기',
  ariaLabel,
  onAfterClose,
  children,
}: SheetProps) {
  const isDesktop = useMediaQuery({ minWidth: 1024 });
  // 빠지는 Dialog 안에서는 open이 옛 값으로 얼어 있으므로 지금 값은 여기서 쥔다
  const latest = useRef({ open, onAfterClose });
  useEffect(() => {
    latest.current = { open, onAfterClose };
  });
  // AnimatePresence의 onExitComplete는 Dialog가 실제로 빠지기 전에 불린다 — 그때 옮긴 초점은
  // Headless UI가 빠지면서(마이크로태스크) 여는 단추로 도로 가져간다. 그래서 빠진 다음 차례에 부른다.
  const afterUnmount = useCallback(() => {
    setTimeout(() => {
      if (!latest.current.open) latest.current.onAfterClose?.();
    }, 0);
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <Dialog
          static
          open={open}
          onClose={onClose}
          // 이름은 role="dialog"가 붙는 Dialog 자신에 둔다 — 안쪽 패널의 aria-label은 대화상자 이름이 되지 않는다
          aria-label={title ? undefined : ariaLabel}
          className="relative z-[100]"
        >
          <InertBackground />
          <OnUnmount run={afterUnmount} />
          <motion.div
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32 }}
            className="fixed inset-0 bg-scrim/[.32]"
          />
          <SheetArea>
            <DialogPanel as={Fragment}>
              <motion.div
                initial={isDesktop ? { opacity: 0, scale: 0.97 } : { y: '100%' }}
                animate={isDesktop ? { opacity: 1, scale: 1 } : { y: 0 }}
                exit={isDesktop ? { opacity: 0, scale: 0.97 } : { y: '100%' }}
                transition={
                  isDesktop
                    ? { duration: 0.2, ease: EASE_OUT }
                    : { duration: 0.32, ease: EASE_DRAWER }
                }
                className="mx-auto max-h-[var(--sheet-max,88dvh)] w-full max-w-[560px] overflow-auto overscroll-contain rounded-t-[18px] bg-sheet text-ink shadow-[0_-10px_40px_-10px_rgb(30_20_10/.35)] lg:rounded-[16px] lg:shadow-[0_30px_80px_-20px_rgb(30_20_10/.45)]"
              >
                <div
                  aria-hidden
                  className="mx-auto mt-2 h-[5px] w-9 rounded-[3px] bg-[rgb(127_127_127/.35)] lg:hidden"
                />
                <div
                  className={`px-[22px] pb-[calc(26px+var(--app-safe-bottom))] ${title ? 'pt-[10px]' : 'pt-[22px]'}`}
                >
                  {title && (
                    <div className="flex min-h-12 items-center gap-2">
                      <DialogTitle as="h2" className="font-sans text-[18px] font-bold">
                        {title}
                      </DialogTitle>
                      <button
                        type="button"
                        onClick={onClose}
                        className="ml-auto min-h-11 px-1 font-sans text-[16px] font-semibold text-accent"
                      >
                        {closeLabel}
                      </button>
                    </div>
                  )}
                  {children}
                </div>
              </motion.div>
            </DialogPanel>
          </SheetArea>
        </Dialog>
      )}
    </AnimatePresence>
  );
}

/** Dialog와 함께 빠질 때 run을 부른다 */
function OnUnmount({ run }: { run: () => void }) {
  useEffect(() => run, [run]);
  return null;
}
