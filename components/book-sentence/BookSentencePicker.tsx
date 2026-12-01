'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { pageLabel, shortDate } from '@/components/books/bookFormat';
import { bookFallbackNotice, sourceLabel } from '@/lib/book-sentence/model';
import type { OwnBookSentence } from '@/lib/book-sentence/types';

export interface PickerEntry {
  id: string;
  date: string;
  fromPage: number | null;
  toPage: number | null;
  quote: string | null;
  note: string | null;
  isPrivate: boolean;
}

const hasQuote = (entry: PickerEntry) => !!entry.quote && /\S/.test(entry.quote);

const ROW =
  'grid grid-cols-[58px_minmax(0,1fr)] gap-x-3 lg:grid-cols-[64px_minmax(0,1fr)] lg:gap-x-5';
const MARGIN = 'self-start font-mono text-[14px] font-medium leading-[1.5]';
const TEXT_BTN =
  'inline-flex min-h-11 items-center px-1 font-sans text-[15px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-progress disabled:opacity-60';

/** 고르기 한 벌의 뿌리와 안내 줄 — 원고가 두 번 그려지므로 부모가 보이는 쪽을 찾아 스크롤·초점을 옮긴다 */
export const PICKER_ROOT = 'data-book-sentence-picker';
export const PICKER_HEAD = 'data-book-sentence-picker-head';

/**
 * 이 책의 문장 고르기 — 원고 흐름을 그대로 둔 채 문장이 있는 기록만 고를 수 있게 한다.
 * 문장 하나가 radio 한 줄이고, 화살표로 옮기고 Space·Enter로 고른다. Esc는 취소.
 * 저장은 부모가 한다(onPick·onAuto). busy인 동안은 누르기와 Esc를 받지 않는다.
 */
export default function BookSentencePicker({
  entries,
  current,
  busy,
  onPick,
  onAuto,
  onCancel,
}: {
  /** 화면의 정렬 순서 그대로 */
  entries: PickerEntry[];
  current: OwnBookSentence | null;
  busy: boolean;
  onPick: (entryId: string) => void;
  onAuto: () => void;
  onCancel: () => void;
}) {
  const candidates = entries.filter(hasQuote);
  const checkedId = candidates.some((e) => e.id === current?.entryId)
    ? (current?.entryId ?? null)
    : null;
  // 로빙 tabindex — Tab으로는 지금 문장(없으면 첫 문장) 하나에만 닿는다
  const [focusId, setFocusId] = useState<string | null>(null);
  const tabId = candidates.some((e) => e.id === focusId)
    ? focusId
    : (checkedId ?? candidates[0]?.id ?? null);
  const radios = useRef(new Map<string, HTMLButtonElement>());
  const label = sourceLabel(current?.source ?? null);

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowDown' || event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!step || candidates.length === 0) return;
    event.preventDefault();
    const at = candidates.findIndex((e) => e.id === tabId);
    const next = candidates[(at + step + candidates.length) % candidates.length];
    setFocusId(next.id);
    radios.current.get(next.id)?.focus();
  };

  return (
    <div
      {...{ [PICKER_ROOT]: '' }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <div
        {...{ [PICKER_HEAD]: '' }}
        className="flex scroll-mt-[calc(72px+var(--app-safe-top))] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-hairline py-3 lg:scroll-mt-10"
      >
        <p className="font-sans text-[16px] font-semibold text-ink">이 책의 문장을 골라 주세요</p>
        <div className="flex items-center gap-3">
          {current?.source === 'picked' && (
            <button
              type="button"
              onClick={onAuto}
              disabled={busy}
              className={clsx(TEXT_BTN, 'text-ink-sub')}
            >
              자동으로 두기
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={clsx(TEXT_BTN, 'text-ink')}
          >
            취소
          </button>
        </div>
      </div>

      <div role="radiogroup" aria-label="이 책의 문장" aria-busy={busy} onKeyDown={move}>
        {entries.map((entry) => {
          const pages = pageLabel(entry.fromPage, entry.toPage);
          const margin = (
            <span className={MARGIN}>
              <time dateTime={entry.date.slice(0, 10)}>{shortDate(entry.date)}</time>
              {pages && (
                <>
                  <br />
                  {pages}
                </>
              )}
            </span>
          );
          if (!hasQuote(entry)) {
            // 생각만 있는 기록은 고를 수 없어 흐리게 자리만 지킨다
            return (
              <div
                key={entry.id}
                className={clsx(ROW, 'border-t border-hairline py-[18px] text-ink-faint')}
              >
                {margin}
                <p className="line-clamp-3 whitespace-pre-line break-words font-serif text-[18px] leading-[1.65]">
                  {entry.note}
                </p>
              </div>
            );
          }
          const checked = entry.id === checkedId;
          return (
            <button
              key={entry.id}
              ref={(el) => {
                if (el) radios.current.set(entry.id, el);
                else radios.current.delete(entry.id);
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={entry.id === tabId ? 0 : -1}
              disabled={busy}
              onFocus={() => setFocusId(entry.id)}
              onClick={() => {
                setFocusId(entry.id);
                onPick(entry.id);
              }}
              className={clsx(
                ROW,
                'min-h-12 w-full border-t border-hairline py-[18px] text-left text-ink-sub focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-progress'
              )}
            >
              {margin}
              <span className="flex min-w-0 items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-6 whitespace-pre-line break-words font-serif text-[21px] font-semibold leading-[1.65] text-ink lg:text-[24px]">
                    {entry.quote}
                  </span>
                  {((checked && label) || entry.isPrivate) && (
                    <span className="mt-1 flex flex-wrap gap-x-3 font-sans text-[14px] font-medium">
                      {checked && label && <span className="text-accent">{label}</span>}
                      {entry.isPrivate && (
                        <span>
                          {(checked && bookFallbackNotice(current?.friendFallback ?? null)) ||
                            '나만 보기'}
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden
                  className={clsx(
                    'mt-[0.45em] grid h-5 w-5 shrink-0 place-items-center rounded-full border-[1.5px] border-current',
                    // 고르지 않은 동그라미도 종이 위 3:1을 넘겨야 누를 자리로 보인다(hairline-strong은 1.5:1)
                    checked ? 'text-accent' : 'text-ink-sub'
                  )}
                >
                  {checked && <span className="h-2.5 w-2.5 rounded-full bg-current" />}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
