'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Ellipsis,
  FileText,
  PenLine,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import ExportRecordsSheet from '@/components/export/ExportRecordsSheet';
import Sheet from '@/components/ui/Sheet';
import { useActionLock } from '@/hooks/useActionLock';
import { apiFetch, SessionExpiredError } from '@/lib/api/fetch';
import BookBookmarkAction from './BookBookmarkAction';
import { BTN_DANGER, BTN_LINE } from './buttonStyles';
import UnfinishBookSheet from './UnfinishBookSheet';

const ROW =
  'flex min-h-[54px] w-full items-center gap-3 border-t border-hairline text-left font-sans text-[17px] font-medium text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

/**
 * 책 메뉴 — 시안 book-layer.html `#bmenu`. 상단 바(모바일)나 옆 칸(데스크톱)의 "더 보기"로 여는 바텀 시트.
 * 책 지우기는 한 번 더 묻는다(덮으며 남긴 글·덧붙인 생각·댓글·좋아요·공유 링크까지 함께 사라지고 되돌릴 수 없다).
 * 다 읽은 책의 완독 취소도 드물게 쓰는 되돌리기라 여기 둔다(onUnfinish를 넘길 때).
 */
export default function BookActionsMenu({
  userBookId,
  title,
  bookId,
  isFinished = false,
  onUnfinish,
  unfinishAction,
  bookmark,
  onPickSentence,
  closing,
  triggerClassName,
}: {
  userBookId: string;
  title: string;
  bookId?: string;
  isFinished?: boolean;
  /** 완독 취소가 끝난 뒤 — 넘기면 다 읽은 책 메뉴에 '완독 취소'가 생긴다 */
  onUnfinish?: () => void;
  unfinishAction?: ReturnType<typeof useActionLock>;
  /** 넘기면 다 읽은 책 메뉴에 '책갈피 꽂기/빼기'가 생긴다 */
  bookmark?: { userId?: string; picked: boolean; onChange: (picked: boolean) => void };
  /** 넘기면 메뉴에 '이 책의 문장 고르기'가 생긴다. 누르면 메뉴를 닫고 부른다 */
  onPickSentence?: () => void;
  /** 넘기면 다 읽은 책 메뉴에 '책 후기 쓰기'(has면 '책 후기 고치기')가 생긴다. 누르면 메뉴를 닫고 부른다 */
  closing?: { has: boolean; onOpen: () => void };
  triggerClassName?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [unfinishOpen, setUnfinishOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [error, setError] = useState('');
  const action = useActionLock();
  // 고르기는 메뉴가 다 닫힌 뒤에 연다 — 닫히는 동안 배경이 inert이고, 다 닫히면 초점이 메뉴 단추로 돌아온다.
  // 그보다 먼저 열면 고르기로 옮긴 초점을 시트가 도로 가져간다.
  const pickAfterClose = useRef(false);

  const closeConfirm = () => {
    if (!action.isLocked()) setConfirmOpen(false);
  };
  const remove = async () => {
    if (!action.acquire()) return;
    setError('');
    try {
      const response = await apiFetch(`/api/books/${userBookId}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('delete failed');
      // A fresh document clears visited pages from the client Router Cache.
      window.location.replace('/books');
    } catch (cause) {
      if (!(cause instanceof SessionExpiredError)) {
        setError('지웠는지 확인하지 못했어요. 다시 시도해 주세요.');
      }
      action.release();
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="책 메뉴"
        aria-haspopup="dialog"
        onClick={() => setMenuOpen(true)}
        className={clsx(
          'grid h-11 w-11 place-items-center rounded-full text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
          triggerClassName
        )}
      >
        <Ellipsis size={23} strokeWidth={1.75} aria-hidden />
      </button>

      <Sheet
        open={menuOpen}
        onClose={() => {
          pickAfterClose.current = false;
          setMenuOpen(false);
        }}
        onAfterClose={() => {
          if (!pickAfterClose.current) return;
          pickAfterClose.current = false;
          // 시트가 빠지며 초점을 메뉴 단추로 돌리는 일(마이크로태스크)이 끝난 다음 차례에 연다
          setTimeout(() => onPickSentence?.(), 0);
        }}
        ariaLabel="책 메뉴"
      >
        <div className="[&>*:last-child]:border-b [&>*:last-child]:border-hairline">
          {isFinished && bookId && (
            <Link href={`/books/${bookId}/excerpts`} className={ROW}>
              <BookOpen size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />
              발췌집 펼치기
            </Link>
          )}
          {isFinished && bookmark && (
            <BookBookmarkAction
              userBookId={userBookId}
              userId={bookmark.userId}
              picked={bookmark.picked}
              onStart={() => setMenuOpen(false)}
              onChange={bookmark.onChange}
              className={ROW}
            />
          )}
          {isFinished && closing && (
            <button
              type="button"
              className={ROW}
              onClick={() => {
                setMenuOpen(false);
                closing.onOpen();
              }}
            >
              <PenLine size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />
              {closing.has ? '책 후기 고치기' : '책 후기 쓰기'}
            </button>
          )}
          {onPickSentence && (
            <button
              type="button"
              className={ROW}
              onClick={() => {
                pickAfterClose.current = true;
                setMenuOpen(false);
              }}
            >
              <BookMarked size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />이
              책의 문장 고르기
            </button>
          )}
          {isFinished && onUnfinish && (
            <button
              type="button"
              className={ROW}
              onClick={() => {
                setMenuOpen(false);
                setUnfinishOpen(true);
              }}
            >
              <RotateCcw size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />
              완독 취소
            </button>
          )}
          <button
            type="button"
            className={ROW}
            onClick={() => {
              setMenuOpen(false);
              setExportOpen(true);
            }}
          >
            <FileText size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />
            기록 꺼내기
          </button>
          <Link href="/search" className={ROW}>
            <Search size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />
            책과 기록 찾기
          </Link>
          <button
            type="button"
            className={clsx(ROW, 'text-danger')}
            onClick={() => {
              setMenuOpen(false);
              setError('');
              setConfirmOpen(true);
            }}
          >
            <Trash2 size={20} strokeWidth={1.75} aria-hidden />이 책 지우기
          </button>
        </div>
      </Sheet>

      <ExportRecordsSheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        scope={{ kind: 'book', userBookId }}
      />

      {onUnfinish && (
        <UnfinishBookSheet
          open={unfinishOpen}
          onClose={() => setUnfinishOpen(false)}
          action={unfinishAction}
          userBookId={userBookId}
          hasClosing={closing?.has}
          onUnfinish={onUnfinish}
        />
      )}

      <Sheet open={confirmOpen} onClose={closeConfirm} title="이 책과 기록을 지울까요?">
        <p className="break-words font-serif text-[18px] font-semibold text-ink">{title}</p>
        <div className="mt-3 space-y-2 font-serif text-[17px] leading-[1.65] text-ink-sub">
          <p>
            이 책과 남긴 문장·생각, 덮으며 남긴 글이 모두 지워져요. 덧붙인 생각, 댓글과 좋아요도
            함께 지워져요.
          </p>
          <p>공유 링크로도 볼 수 없게 되고, 지운 기록은 되돌릴 수 없어요.</p>
        </div>
        {error && (
          <p role="alert" className="mt-4 font-sans text-caption text-danger">
            {error}
          </p>
        )}
        <div className="mt-5 flex gap-2" aria-busy={action.busy}>
          <button
            type="button"
            onClick={closeConfirm}
            disabled={action.busy}
            data-autofocus
            className={`${BTN_LINE} flex-1`}
          >
            그대로 두기
          </button>
          <button
            type="button"
            onClick={remove}
            disabled={action.busy}
            className={`${BTN_DANGER} flex-1`}
          >
            {action.busy ? '지우는 중…' : '책과 기록 지우기'}
          </button>
        </div>
      </Sheet>
    </>
  );
}
