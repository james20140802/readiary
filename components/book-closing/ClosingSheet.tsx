'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Sheet from '@/components/ui/Sheet';
import { Textarea } from '@/components/ui/Textarea';
import Switch from '@/components/entries/Switch';
import { BTN_DANGER, BTN_INK, BTN_LINE } from '@/components/books/buttonStyles';
import { useActionLock } from '@/hooks/useActionLock';
import { SessionExpiredError } from '@/lib/api/fetch';
import {
  BookClosingSaveError,
  deleteBookClosing,
  saveBookClosing,
} from '@/lib/book-closing/client';
import { CLOSING_MAX } from '@/lib/book-closing/model';
import type { OwnBookClosing, OwnBookClosingText } from '@/lib/book-closing/types';

const SAVE_FAILED = '덮으며를 남기지 못했어요. 잠시 뒤 다시 해 주세요.';
const DELETE_FAILED = '덮으며를 지우지 못했어요. 잠시 뒤 다시 해 주세요.';

interface ClosingSheetProps {
  open: boolean;
  onClose: () => void;
  userBookId: string;
  /** 고칠 글. 없으면 새로 쓴다 */
  initial: OwnBookClosingText | null;
  /** 완독 직후의 권유로 열렸는가 */
  invite?: boolean;
  /** 남기거나 고친 뒤 — 시트는 부르는 쪽이 닫는다 */
  onSaved: (next: OwnBookClosing) => void;
  onDeleted: (next: OwnBookClosing) => void;
  /** 다른 화면이 그새 글을 바꿔 저장·삭제가 거절됐을 때 — 뒤의 화면을 새로 읽게 한다. 시트와 쓰던 글은 그대로다 */
  onStale?: () => void;
}

type View = 'write' | 'discard' | 'delete';

/** 덮으며를 쓰고 고치고 지우는 시트. 닫으려 할 때·지울 때는 시트 안이 확인으로 바뀐다 */
export default function ClosingSheet({
  open,
  onClose,
  userBookId,
  initial,
  invite = false,
  onSaved,
  onDeleted,
  onStale,
}: ClosingSheetProps) {
  const action = useActionLock();
  const privateId = useId();
  const privateHelpId = useId();
  const bodyId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const keepWritingRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const startBody = initial?.body ?? '';
  const startPrivate = initial?.isPrivate ?? false;
  const [body, setBody] = useState(startBody);
  const [isPrivate, setIsPrivate] = useState(startPrivate);
  const [view, setView] = useState<View>('write');
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);

  // 닫혔다 다시 열리면 입력·확인 상태가 initial로 돌아간다
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setBody(startBody);
      setIsPrivate(startPrivate);
      setView('write');
      setError(null);
    }
  }

  // 화면이 바뀔 때 기본 초점을 직접 옮긴다 — 확인 화면은 Dialog가 열린 뒤에 그려져 data-autofocus가 닿지 않는다
  useEffect(() => {
    if (!open) return;
    const target =
      view === 'discard'
        ? keepWritingRef.current
        : view === 'delete'
          ? keepRef.current
          : bodyRef.current;
    target?.focus();
  }, [open, view]);

  const editing = initial !== null;
  const dirty = body !== startBody || isPrivate !== startPrivate;
  const busy = action.busy;
  const title = invite && !editing ? '다 읽은 책으로 꽂았어요.' : '덮으며';
  const label =
    invite && !editing ? '이 책을 덮으며 남길 말이 있나요?' : '이 책을 덮으며 남기는 글';

  const backToWrite = () => {
    setError(null);
    setView('write');
  };

  // 닫으려 할 때 — 저장 중이면 무시, 확인 화면이면 쓰던 글로 돌아가고, 바뀐 것이 있으면 확인, 없으면 바로 닫는다.
  // 확인 화면에서 Esc·바깥 누르기·닫기가 버리기나 지우기 쪽으로 가면 쓴 글을 잃는다
  const requestClose = () => {
    if (action.isLocked()) return;
    if (view !== 'write') {
      backToWrite();
      return;
    }
    if (dirty) {
      setView('discard');
      return;
    }
    onClose();
  };

  const run = async (
    task: () => Promise<OwnBookClosing>,
    done: (next: OwnBookClosing) => void,
    failed: string,
    useServerMessage: boolean
  ) => {
    if (!action.acquire()) return;
    setError(null);
    try {
      done(await task());
    } catch (e) {
      // 세션이 끊겨 로그인 화면으로 가는 중이다 — 문구를 더하지 않는다
      if (!(e instanceof SessionExpiredError)) {
        // 다른 화면이 바꾼 글이면 지우기에서도 서버 문구로 알린다 — 다시 열어야 그 글이 보인다
        const stale = e instanceof BookClosingSaveError && e.stale;
        setError(
          (useServerMessage || stale) && e instanceof BookClosingSaveError && e.userMessage
            ? e.userMessage
            : failed
        );
        if (stale) onStale?.();
      }
    } finally {
      action.release();
    }
  };

  // 열 때 본 글의 시각 — 거절된 뒤 다시 눌러도 바꾸지 않는다. 다시 열어 다른 글을 보기 전까지 덮어쓰지 않게 한다
  const knownUpdatedAt = initial?.updatedAt ?? null;
  const save = () =>
    run(
      () => saveBookClosing(userBookId, body, isPrivate, knownUpdatedAt),
      onSaved,
      SAVE_FAILED,
      true
    );
  const remove = () =>
    run(() => deleteBookClosing(userBookId, knownUpdatedAt), onDeleted, DELETE_FAILED, false);

  return (
    <Sheet open={open} onClose={requestClose} title={title}>
      {view === 'write' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) void save();
          }}
        >
          <Textarea
            variant="line"
            fullWidth
            autoGrow
            rows={5}
            label={label}
            id={bodyId}
            ref={bodyRef}
            data-autofocus
            maxLength={CLOSING_MAX}
            value={body}
            disabled={busy}
            onChange={(e) => setBody(e.target.value)}
            // 긴 글은 칸 안에서 넘겨 읽는다 — 시트가 넘치면 자동 높이 맞춤이 시트 스크롤을 맨 위로 튕긴다
            className="max-h-[45dvh] overflow-y-auto font-serif"
          />
          <div className="mt-4 flex min-h-[54px] items-center gap-3 border-y border-hairline font-sans text-[17px] font-medium text-ink">
            <span id={privateId}>나만 보기</span>
            <Switch
              checked={isPrivate}
              labelledBy={privateId}
              describedBy={privateHelpId}
              disabled={busy}
              onChange={setIsPrivate}
            />
          </div>
          <p id={privateHelpId} className="mt-2 font-sans text-caption text-ink-sub">
            {isPrivate ? '나만 볼 수 있어요.' : '친구가 볼 수 있어요.'}
          </p>
          {error && (
            <p role="alert" className="mt-3 font-sans text-caption text-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex items-center gap-2" aria-busy={busy}>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView('delete');
                }}
                disabled={busy}
                className="min-h-12 px-3 font-sans text-[17px] font-semibold text-danger disabled:opacity-50"
              >
                지우기
              </button>
            )}
            {invite && !editing && (
              <button
                type="button"
                onClick={requestClose}
                disabled={busy}
                className={`${BTN_LINE} flex-1`}
              >
                다음에
              </button>
            )}
            <button type="submit" disabled={busy || !body.trim()} className={`${BTN_INK} flex-1`}>
              {busy ? '남기는 중…' : editing ? '고쳐 남기기' : '남기기'}
            </button>
          </div>
        </form>
      )}

      {view === 'discard' && (
        <div>
          <p className="font-serif text-[18px] leading-[1.7] text-ink">쓰던 글을 버릴까요?</p>
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              ref={keepWritingRef}
              onClick={backToWrite}
              data-autofocus
              className={`${BTN_LINE} flex-1`}
            >
              계속 쓰기
            </button>
            <button type="button" onClick={onClose} className={`${BTN_INK} flex-1`}>
              버리기
            </button>
          </div>
        </div>
      )}

      {view === 'delete' && (
        <div>
          <p className="font-serif text-[18px] leading-[1.7] text-ink">
            덮으며 남긴 글을 지울까요?
          </p>
          <p className="mt-1 font-serif text-[17px] leading-[1.65] text-ink-sub">
            지운 글은 되돌릴 수 없어요.
          </p>
          {error && (
            <p role="alert" className="mt-3 font-sans text-caption text-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex gap-2" aria-busy={busy}>
            <button
              type="button"
              ref={keepRef}
              onClick={backToWrite}
              disabled={busy}
              data-autofocus
              className={`${BTN_LINE} flex-1`}
            >
              그대로 두기
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy}
              className={`${BTN_DANGER} flex-1`}
            >
              {busy ? '지우는 중…' : '지우기'}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
