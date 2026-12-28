'use client';

import { useLayoutEffect, useRef } from 'react';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import QuotePickRow from '@/components/entry/QuotePickRow';
import { pickFromCandidate } from '@/lib/monthly-excerpt/compose';
import type { ComposePick } from '@/lib/monthly-excerpt/compose';
import { dayLabel } from '@/lib/monthly-excerpt/month';
import type { Candidate } from '@/lib/monthly-excerpt/types';
import type { useCandidates, useMonthBooks } from './useComposeData';

interface PickStepProps {
  list: ReturnType<typeof useCandidates>;
  chips: ReturnType<typeof useMonthBooks>;
  picks: ComposePick[];
  onToggle: (pick: ComposePick) => void;
  /** 고른 문장만 보는 중 */
  pickedView: boolean;
}

/** 1단계 — 그달 문장을 책 칩으로 좁히며 훑고 체크한다 (시안 picking-quotes A) */
export default function PickStep({ list, chips, picks, onToggle, pickedView }: PickStepProps) {
  const checked = new Set(picks.map((p) => p.entryId));
  const total = chips.books?.reduce((sum, b) => sum + b.quoteCount, 0) ?? null;

  // 고른 문장 보기에서 해제하면 그 줄이 사라진다. 초점이 body로 떨어지지 않게 다음 줄(없으면 목록)로 옮긴다.
  const pickedList = useRef<HTMLUListElement>(null);
  const allList = useRef<HTMLDivElement>(null);
  const removedAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    const index = removedAt.current;
    if (index === null) return;
    removedAt.current = null;
    if (pickedView) {
      const boxes =
        pickedList.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      boxes?.[Math.min(index, boxes.length - 1)]?.focus();
    } else {
      // 마지막 줄까지 해제하면 ComposeFlow가 전체 문장 보기로 되돌린다
      allList.current?.focus();
    }
  }, [picks, pickedView]);

  if (pickedView) {
    return (
      <div>
        <ul ref={pickedList}>
          {picks.map((p, i) => (
            <QuotePickRow
              key={p.entryId}
              quote={p.quote}
              meta={rowMeta(p)}
              checked
              onToggle={() => {
                removedAt.current = i;
                onToggle(p);
              }}
            />
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div>
      <div role="group" aria-label="책으로 좁히기">
        <div className="-mx-6 flex gap-1.5 overflow-x-auto px-6 pb-1.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Chip
            selected={list.userBookId === null}
            aria-pressed={list.userBookId === null}
            onClick={() => list.select(null)}
            className="flex-none"
          >
            전체{total !== null && ` ${total}`}
          </Chip>
          {chips.books?.map((b) => (
            <Chip
              key={b.userBookId}
              selected={list.userBookId === b.userBookId}
              aria-pressed={list.userBookId === b.userBookId}
              onClick={() => list.select(b.userBookId)}
              className="max-w-[16rem] flex-none"
            >
              <span className="truncate">{b.title}</span>
              <span className="flex-none">{b.quoteCount}</span>
            </Chip>
          ))}
        </div>
        {chips.status === 'loading' && (
          <p role="status" className="mt-1.5 font-sans text-fine text-ink-faint">
            책 목록을 불러오는 중이에요.
          </p>
        )}
        {chips.status === 'error' && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 font-sans text-fine text-ink-sub">
            책 목록을 불러오지 못했어요.
            <button
              type="button"
              onClick={() => void chips.reload()}
              className="min-h-10 font-semibold text-accent"
            >
              다시 시도
            </button>
          </p>
        )}
      </div>

      <div
        ref={allList}
        tabIndex={-1}
        role="group"
        aria-label="문장 목록"
        className="mt-2 outline-none"
        aria-busy={list.status === 'loading'}
      >
        {list.status === 'loading' && <ListSkeleton />}
        {list.status === 'error' && (
          <div role="alert" className="border-t border-hairline py-6 text-center">
            <p className="font-sans text-body text-ink-sub">문장을 불러오지 못했어요.</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={list.reload}>
              다시 시도
            </Button>
          </div>
        )}
        {list.status === 'ready' && list.items.length === 0 && (
          <p className="border-t border-hairline py-8 text-center font-sans text-body text-ink-sub">
            {list.userBookId
              ? '이 책에는 고를 수 있는 문장이 없어요.'
              : '이 달에는 고를 수 있는 문장이 없어요.'}
          </p>
        )}
        {list.status === 'ready' && list.items.length > 0 && (
          <>
            <ul>
              {list.items.map((c) => (
                <QuotePickRow
                  key={c.entryId}
                  quote={c.quote}
                  meta={rowMeta(c)}
                  checked={checked.has(c.entryId)}
                  onToggle={() => onToggle(pickFromCandidate(c))}
                />
              ))}
            </ul>
            <div aria-live="polite" className="border-t border-hairline pt-4 text-center">
              {list.moreStatus === 'error' && (
                <p className="mb-2 font-sans text-fine text-ink-sub">
                  다음 문장을 불러오지 못했어요.
                </p>
              )}
              {list.hasMore ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={list.moreStatus === 'loading'}
                  onClick={() => void list.loadMore()}
                >
                  {list.moreStatus === 'loading'
                    ? '불러오는 중…'
                    : list.moreStatus === 'error'
                      ? '다시 시도'
                      : '더 보기'}
                </Button>
              ) : (
                <p className="font-sans text-fine text-ink-faint">문장을 모두 보았어요.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** 문장 아래 한 줄 — 책과 날짜, 생각·비공개 여부 */
const rowMeta = (row: Candidate | ComposePick) =>
  [row.bookTitle, dayLabel(row.date), row.hasNote && '생각 있음', row.isPrivate && '비공개']
    .filter(Boolean)
    .join(' · ');

function ListSkeleton() {
  return (
    <div role="status" aria-label="문장을 불러오는 중이에요">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="grid grid-cols-[28px_1fr] gap-x-2.5 border-t border-hairline py-3">
          <span className="mt-0.5 h-[22px] w-[22px] rounded-full bg-hairline motion-safe:animate-pulse" />
          <span className="block">
            <span className="block h-4 w-[92%] rounded-sm bg-hairline motion-safe:animate-pulse" />
            <span className="mt-2 block h-4 w-[64%] rounded-sm bg-hairline motion-safe:animate-pulse" />
            <span className="mt-2 block h-3 w-[40%] rounded-sm bg-hairline motion-safe:animate-pulse" />
          </span>
        </div>
      ))}
    </div>
  );
}
