'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import QuotePickRow from '@/components/entry/QuotePickRow';
import { monthDay } from '@/components/entry/dates';
import ActionBar, { BAR_TEXT_BUTTON } from '@/components/shell/ActionBar';
import { useTopBar } from '@/components/shell/TopBarContext';
import type { ExcerptBookletProps } from '@/components/books/ExcerptBooklet';
import { useActionLock } from '@/hooks/useActionLock';
import { todayKST } from '@/lib/dates';
import {
  canAddToExport,
  exceedsExportLimit,
  excerptExportLimit,
  initialExportSelection,
} from '@/lib/export/excerpt-limit';
import ExcerptCapture, { type CaptureFailure, type ExportMode } from './ExcerptCapture';

type ExportQuote = ExcerptBookletProps['quotes'][number] & { isPrivate?: boolean };

interface ExcerptExportFlowProps extends Omit<ExcerptBookletProps, 'quotes'> {
  quotes: ExportQuote[];
  /** 읽던 발췌집 */
  backHref: string;
}

type Step = 'pick' | 'image';
type Made = { files: File[]; urls: string[] } | { failure: CaptureFailure };

const FAILURE_TEXT: Record<CaptureFailure, string> = {
  'too-long': '문장이 길어 한 장으로는 만들 수 없어요. ‘카드로 나누어’를 골라 주세요.',
  failed: '이미지를 만들지 못했어요.',
};

/**
 * 발췌집 이미지 내보내기 — 담을 문장 고르기 → 이미지 확인·저장을 한 화면의 두 단계로 둔다.
 * 책별 발췌집과 달의 발췌집이 같이 쓴다. 고른 문장은 저장하지 않는다.
 *
 * 캡처(수 초)가 끝난 뒤 곧바로 navigator.share를 부르면 Safari가 사용자 제스처가 아니라며
 * 거부한다. 그래서 만든 이미지를 먼저 보여 주고, 공유·저장은 하단 바의 버튼(새 제스처)에서 한다.
 */
export default function ExcerptExportFlow({
  quotes: allQuotes,
  backHref,
  ...booklet
}: ExcerptExportFlowProps) {
  const { bookTitle, monthly, coverQuote } = booklet;
  useTopBar({ title: '이미지로 내보내기', back: { href: backHref, label: '발췌집' } });

  // 한 책의 문장을 너무 많이 앱 밖으로 내보내지 않게 책마다 고른 문장만 담는다(lib/export/excerpt-limit.ts)
  const limit = excerptExportLimit();
  const limited = exceedsExportLimit(allQuotes, limit, bookTitle);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(initialExportSelection(allQuotes, limit, bookTitle))
  );
  const quotes = allQuotes.filter((q) => selected.has(q.id));
  const hasPrivate = quotes.some((q) => q.isPrivate);

  const [step, setStep] = useState<Step>('pick');
  const [book, setBook] = useState<string | null>(null);
  // '고른 문장'을 누른 순간의 목록. 그 안에서 해제해도 줄이 사라지지 않아 바로 되돌릴 수 있다
  const [pickedView, setPickedView] = useState<ReadonlySet<string> | null>(null);

  const [mode, setMode] = useState<ExportMode>('cards');
  // 만든 이미지는 형식마다 쥐고 있다가 고른 문장이 바뀌면 버린다. 카드가 많아도 탭 메모리가
  // 버티도록 data URL 대신 Blob(File)과 object URL만 쥔다
  const [made, setMade] = useState<Partial<Record<ExportMode, Made>>>({});
  const urlsRef = useRef<string[]>([]);
  const revokeAll = () => {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = [];
  };
  useEffect(() => revokeAll, []);

  // 단계가 바뀌면 키보드·낭독기 초점을 새 단계의 제목으로 옮긴다
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [step]);

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else if (canAddToExport(allQuotes, selected, id, limit, bookTitle)) next.add(id);
    else return;
    setSelected(next);
    revokeAll();
    setMade({});
  };

  const result = made[mode];
  const ready = result && 'files' in result ? result : null;
  const failure = result && 'failure' in result ? result.failure : null;

  const action = useActionLock();
  // http dev 서버 같은 비보안 컨텍스트에는 navigator.share가 아예 없다
  const canUseShareSheet =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const saveFiles = async (files: File[]) => {
    await Promise.all(
      files.map(
        (file, i) =>
          new Promise<void>((resolve) => {
            // 저장 전용 URL을 따로 만든다 — 스태거 도중 화면을 떠나
            // 미리보기 URL이 revoke돼도 예약된 다운로드가 살아남도록
            const blobUrl = URL.createObjectURL(file);
            setTimeout(() => {
              const anchor = document.createElement('a');
              anchor.href = blobUrl;
              anchor.download = file.name;
              anchor.click();
              setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
              resolve();
            }, i * 300);
          })
      )
    );
    toast.success(
      files.length === 1
        ? '발췌집 이미지를 저장했습니다.'
        : `이미지 ${files.length}장을 저장했습니다.`
    );
  };

  const save = async () => {
    if (!ready || !action.acquire()) return;
    try {
      await saveFiles(ready.files);
    } finally {
      action.release();
    }
  };

  const share = async () => {
    if (!ready || !action.acquire()) return;
    const { files } = ready;
    try {
      if (!navigator.canShare?.({ files })) {
        await saveFiles(files);
        return;
      }
      await navigator.share({
        files,
        title: monthly ? `달의 발췌집 — ${monthly.label}` : `발췌집 — ${bookTitle}`,
      });
    } catch (error) {
      if ((error as DOMException)?.name !== 'AbortError') {
        console.error('발췌집 공유 실패:', error);
        toast.error('공유에 실패했습니다.');
      }
    } finally {
      action.release();
    }
  };

  const picking = step === 'pick';

  return (
    <div className={`mx-auto w-full pb-28 lg:pb-32 ${picking ? 'max-w-[640px]' : 'max-w-[960px]'}`}>
      <div className="flex items-baseline justify-between gap-3 font-sans text-caption">
        <span className="min-w-0 truncate font-semibold text-ink">
          {monthly ? monthly.label : bookTitle}
        </span>
        <span className="flex-none text-ink-sub">{picking ? '1/2 고르기' : '2/2 이미지'}</span>
      </div>
      <h2
        ref={heading}
        tabIndex={-1}
        className="mt-3 break-keep font-serif text-[20px] font-bold leading-[1.4] text-ink outline-none"
      >
        {picking ? '이미지에 담을 문장' : '이렇게 내보내요'}
      </h2>
      {picking && (
        <p className="mt-0.5 break-keep font-sans text-caption text-ink-sub">
          {limited
            ? `책 한 권에서 ${limit}문장까지 이미지로 내보낼 수 있어요. 책의 문장을 많이 공개하면 저작권 문제가 될 수 있어서예요.`
            : '빼고 싶은 문장은 눌러서 해제해 주세요'}
        </p>
      )}
      <p role="status" className="mb-3 mt-0.5 font-sans text-caption font-semibold text-ink">
        {hasPrivate && '비공개 문장이 포함돼요'}
      </p>

      {picking ? (
        <PickList
          quotes={allQuotes}
          fallbackBook={bookTitle}
          selected={selected}
          limit={limit}
          book={book}
          onBook={setBook}
          pickedView={pickedView}
          onToggle={toggle}
        />
      ) : (
        <>
          <div role="group" aria-label="이미지 형식" className="flex gap-1.5">
            {(['cards', 'long'] as const).map((m) => (
              <Chip
                key={m}
                selected={mode === m}
                aria-pressed={mode === m}
                disabled={action.busy}
                onClick={() => setMode(m)}
                className="min-h-11"
              >
                {m === 'cards' ? '카드로 나누어' : '한 장으로'}
              </Chip>
            ))}
          </div>
          <p className="mt-2 break-keep font-sans text-caption text-ink-sub">
            {mode === 'cards'
              ? '인스타그램에 맞는 4:5 카드 여러 장 · 긴 문장은 다음 장으로 이어져요'
              : '표지부터 판권장까지 긴 이미지 하나'}
          </p>

          {!result && (
            <p role="status" className="py-24 text-center font-sans text-body text-ink-sub">
              발췌집을 조판하는 중…
            </p>
          )}
          {failure && (
            <div role="alert" className="mt-4 border-t border-hairline py-10 text-center">
              <p className="break-keep font-sans text-body text-ink-sub">{FAILURE_TEXT[failure]}</p>
              {failure === 'failed' && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-3"
                  onClick={() => setMade((prev) => ({ ...prev, [mode]: undefined }))}
                >
                  다시 시도
                </Button>
              )}
            </div>
          )}
          {ready && (
            <>
              {mode === 'cards' ? (
                <CardStrip urls={ready.urls} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={ready.urls[0]}
                  alt="발췌집 이미지 1"
                  className="mx-auto mt-4 w-full max-w-[540px] rounded-[4px] border border-hairline"
                />
              )}
              <p className="mt-4 break-keep font-sans text-caption text-ink-sub">
                {canUseShareSheet
                  ? '아이폰에서 저장이 안 되면 이미지를 길게 눌러 ‘사진에 저장’을 고르세요.'
                  : '이 환경에서는 공유 창을 열 수 없어요. 아이폰·아이패드에서는 이미지를 길게 눌러 ‘사진에 저장’을 고르세요.'}
              </p>
            </>
          )}

          {!result && (
            <ExcerptCapture
              key={mode}
              mode={mode}
              {...booklet}
              quotes={quotes}
              // 표지도 고른 문장에 맞춘다 — 고르지 않은 표지 문장은 싣지 않고, 달의 책별 수는 다시 센다
              coverQuote={quotes.some((q) => q.quote === coverQuote) ? coverQuote : null}
              monthly={
                monthly?.booksFor
                  ? { ...monthly, books: monthly.booksFor(quotes.map((q) => q.id)) }
                  : monthly
              }
              onDone={(files) => {
                const urls = files.map((file) => URL.createObjectURL(file));
                urlsRef.current.push(...urls);
                setMade((prev) => ({ ...prev, [mode]: { files, urls } }));
              }}
              onFail={(reason) => setMade((prev) => ({ ...prev, [mode]: { failure: reason } }))}
            />
          )}
        </>
      )}

      <ActionBar wide={!picking}>
        {picking ? (
          <>
            {quotes.length === 0 && !pickedView ? (
              <span className="px-3 font-sans text-button-sm text-ink-sub">문장을 골라 주세요</span>
            ) : (
              <button
                type="button"
                aria-pressed={pickedView !== null}
                onClick={() => {
                  setPickedView(pickedView ? null : selected);
                  window.scrollTo(0, 0);
                }}
                className={BAR_TEXT_BUTTON}
              >
                {pickedView ? '전체 문장 보기' : `고른 문장 ${quotes.length}`}
              </button>
            )}
            <Button disabled={quotes.length === 0} onClick={() => setStep('image')}>
              이미지 만들기
            </Button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={action.busy}
              onClick={() => setStep('pick')}
              className={BAR_TEXT_BUTTON}
            >
              다시 고르기
            </button>
            <span className="flex gap-1.5">
              <Button
                variant={canUseShareSheet ? 'secondary' : 'primary'}
                className={clsx(canUseShareSheet && 'max-[379px]:px-4')}
                disabled={!ready || action.busy}
                onClick={() => void save()}
              >
                저장
              </Button>
              {canUseShareSheet && (
                <Button
                  className="max-[379px]:px-4"
                  disabled={!ready || action.busy}
                  onClick={() => void share()}
                >
                  공유하기
                </Button>
              )}
            </span>
          </>
        )}
      </ActionBar>
    </div>
  );
}

function PickList({
  quotes,
  fallbackBook,
  selected,
  limit,
  book,
  onBook,
  pickedView,
  onToggle,
}: {
  quotes: ExportQuote[];
  fallbackBook: string;
  selected: ReadonlySet<string>;
  limit: number;
  book: string | null;
  onBook: (key: string | null) => void;
  pickedView: ReadonlySet<string> | null;
  onToggle: (id: string) => void;
}) {
  const today = todayKST();
  const keyOf = (q: ExportQuote) => q.bookKey ?? q.bookTitle ?? fallbackBook;
  const books = new Map<string, { title: string; count: number }>();
  for (const q of quotes) {
    const entry = books.get(keyOf(q));
    if (entry) entry.count += 1;
    else books.set(keyOf(q), { title: q.bookTitle ?? fallbackBook, count: 1 });
  }
  const shown = pickedView
    ? quotes.filter((q) => pickedView.has(q.id))
    : quotes.filter((q) => book === null || keyOf(q) === book);

  return (
    <>
      {!pickedView && books.size > 1 && (
        <div
          role="group"
          aria-label="책으로 좁히기"
          className="-mx-6 mb-2 flex gap-1.5 overflow-x-auto px-6 pb-1.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          <Chip
            selected={book === null}
            aria-pressed={book === null}
            onClick={() => onBook(null)}
            className="flex-none"
          >
            전체 {quotes.length}
          </Chip>
          {[...books].map(([key, b]) => (
            <Chip
              key={key}
              selected={book === key}
              aria-pressed={book === key}
              onClick={() => onBook(key)}
              className="max-w-[16rem] flex-none"
            >
              <span className="truncate">{b.title}</span>
              <span className="flex-none">{b.count}</span>
            </Chip>
          ))}
        </div>
      )}
      <ul aria-label={pickedView ? '고른 문장' : '문장 목록'}>
        {shown.map((q) => {
          const checked = selected.has(q.id);
          const full = !checked && !canAddToExport(quotes, selected, q.id, limit, fallbackBook);
          return (
            <QuotePickRow
              key={q.id}
              quote={q.quote}
              meta={[
                q.bookTitle,
                monthDay(q.date, today),
                q.isPrivate && '비공개',
                full && `이 책은 ${limit}문장을 다 골랐어요`,
              ]
                .filter(Boolean)
                .join(' · ')}
              checked={checked}
              disabled={full}
              onToggle={() => onToggle(q.id)}
            />
          );
        })}
      </ul>
    </>
  );
}

/** 만든 카드 — 모바일은 옆으로 넘겨 크게 보고, 넓은 화면은 한눈에 펼친다 */
function CardStrip({ urls }: { urls: string[] }) {
  const strip = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max > 0) setAt(Math.round((el.scrollLeft / max) * (urls.length - 1)));
  };
  return (
    <>
      <ul
        ref={strip}
        onScroll={onScroll}
        tabIndex={0}
        aria-label={`발췌집 카드 ${urls.length}장`}
        className="-mx-6 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {urls.map((src, i) => (
          <li key={src} className="w-[82%] max-w-[400px] flex-none snap-center lg:w-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={`발췌집 이미지 ${i + 1}`}
              width={540}
              height={675}
              loading="lazy"
              decoding="async"
              className="h-auto w-full rounded-[4px] border border-hairline"
            />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-center font-mono text-[13px] font-medium text-ink-sub">
        <span className="lg:hidden">
          {at + 1} / {urls.length}
        </span>
        <span className="hidden lg:inline">카드 {urls.length}장</span>
      </p>
    </>
  );
}
