'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { toBlob } from 'html-to-image';
import Seal from '@/components/ui/Seal';
import ExcerptBooklet, {
  CoverQuote,
  MonthlyBooks,
  koreanCount,
  type ExcerptBookletProps,
} from '@/components/books/ExcerptBooklet';
import { exceedsCanvasLimits, pixelRatioFor } from '@/lib/share/canvas-limits';
import { LIGHT_PALETTE } from '@/lib/share/palette';
import { formatReadingPeriod } from '@/lib/dates';
import { layoutQuote, QUOTE_TIERS, type QuotePage } from '@/lib/export/excerpt-cards';

export type ExportMode = 'long' | 'cards';
/** too-long: 한 장으로는 캔버스 한도를 넘는다 · failed: 그 밖의 실패 */
export type CaptureFailure = 'too-long' | 'failed';

/**
 * 문장 칸에 글자가 다 들어가는가. 재는 카드와 찍는 카드가 같은 조판을 쓴다.
 */
function quoteFits(card: HTMLElement): boolean {
  const slot = card.querySelector('[data-card-slot]');
  const quote = card.querySelector('blockquote');
  return !slot || !quote || quote.offsetHeight <= slot.clientHeight;
}

const quoteClass = (tier: number) =>
  `whitespace-pre-wrap break-words text-center font-serif text-ink ${QUOTE_TIERS[tier]}`;

type CardPage = QuotePage & { id: string; number: number; source: string };

/** 재는 카드의 글자를 바꿔 가며 문장마다 카드를 나눈다 */
function layoutCards(
  probe: HTMLElement,
  quotes: { id: string; quote: string; source: string }[]
): CardPage[] {
  const quoteEl = probe.querySelector('blockquote')!;
  const sourceEl = probe.querySelector('[data-card-source]')!;
  return quotes.flatMap(({ id, quote, source }, index) => {
    sourceEl.textContent = source;
    const pages = layoutQuote(quote, (text, tier) => {
      quoteEl.className = quoteClass(tier);
      quoteEl.textContent = text;
      return quoteFits(probe);
    });
    return pages.map((page) => ({ ...page, id, number: index + 1, source }));
  });
}

/** 재기 전에 카드가 쓸 글꼴을 받아 둔다 — 대체 글꼴로 재면 나누는 자리가 틀어진다 */
async function loadCardFonts(probe: HTMLElement, text: string) {
  const quoteEl = probe.querySelector('blockquote')!;
  for (let tier = 0; tier < QUOTE_TIERS.length; tier++) {
    quoteEl.className = quoteClass(tier);
    await document.fonts?.load(getComputedStyle(quoteEl).font, text);
  }
}

function QuoteCard({
  page,
  cardRef,
}: {
  page: Pick<CardPage, 'text' | 'tier' | 'part' | 'parts' | 'number' | 'source'>;
  cardRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div ref={cardRef} style={{ width: 540, height: 675, ...LIGHT_PALETTE }} className="bg-paper">
      <div className="flex h-full w-full flex-col px-12 py-10">
        <div className="text-center font-serif text-[13px] font-normal leading-5 tabular-nums text-accent">
          {page.number}
          {page.parts > 1 ? ` · ${page.part}/${page.parts}` : ''}
        </div>
        <div data-card-slot className="my-4 flex min-h-0 flex-1 items-center justify-center">
          <blockquote className={quoteClass(page.tier)}>{page.text}</blockquote>
        </div>
        <div className="text-center">
          <p
            data-card-source
            className="break-words font-serif text-[13px] font-normal leading-5 text-ink-sub"
          >
            {page.source}
          </p>
          <p className="mt-2 whitespace-nowrap font-sans text-seal uppercase text-ink-faint">
            READIARY
          </p>
        </div>
      </div>
    </div>
  );
}

interface ExcerptCaptureProps extends ExcerptBookletProps {
  mode: ExportMode;
  onDone: (files: File[]) => void;
  onFail: (reason: CaptureFailure) => void;
}

/**
 * 발췌집을 화면 밖에 조판해 이미지로 찍는다 — 긴 이미지 한 장 또는 4:5 카드 여러 장.
 * 마운트하면 한 번 찍고 결과를 알린다. 도중에 언마운트하면 남은 캡처를 멈추고 아무것도 알리지 않는다.
 * 다시 찍으려면 key를 바꿔 새로 마운트한다.
 */
export default function ExcerptCapture({ mode, onDone, onFail, ...props }: ExcerptCaptureProps) {
  const { bookTitle, author, quotes, entryDates, monthly, coverQuote } = props;
  const longRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const probeRef = useRef<HTMLDivElement>(null);
  const [cardPages, setCardPages] = useState<CardPage[] | null>(null);
  const readingPeriod = formatReadingPeriod(entryDates);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await document.fonts?.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (cancelled) return;
        if (mode === 'cards') {
          const probe = probeRef.current;
          if (!probe) throw new Error('재는 카드 없음');
          await loadCardFonts(probe, quotes.map((q) => q.quote).join(''));
          if (cancelled) return;
          const pages = layoutCards(
            probe,
            quotes.map((q) => ({
              id: q.id,
              quote: q.quote,
              source: `『${q.bookTitle ?? bookTitle}』${author ? ` — ${author}` : ''}`,
            }))
          );
          cardRefs.current.length = pages.length + 2;
          flushSync(() => setCardPages(pages));
          await new Promise((r) => requestAnimationFrame(r));
          if (cancelled) return;
          // 잰 값과 찍을 카드가 어긋나면 잘린 그림을 내보내지 않고 실패로 알린다
          if (!cardRefs.current.every((card) => !card || quoteFits(card))) {
            throw new Error('카드 넘침');
          }
        }
        const targets = (mode === 'long' ? [longRef.current] : cardRefs.current).filter(
          (el): el is HTMLDivElement => el != null
        );
        if (targets.length === 0) throw new Error('캡처 대상 없음');
        if (mode === 'long') {
          const { width, height } = targets[0].getBoundingClientRect();
          if (exceedsCanvasLimits(width, height)) {
            onFail('too-long');
            return;
          }
        }
        // Safari는 첫 캡처에서 웹폰트가 빠지는 일이 있어 한 번 버리고 시작한다
        await toBlob(targets[0], { pixelRatio: pixelRatioFor(targets[0]), cacheBust: true });
        const files: File[] = [];
        for (let i = 0; i < targets.length; i++) {
          // 형식을 바꾸거나 페이지를 떠나면 남은 카드 캡처를 즉시 중단한다
          if (cancelled) return;
          const blob = await toBlob(targets[i], {
            pixelRatio: pixelRatioFor(targets[i]),
            cacheBust: true,
          });
          if (!blob) throw new Error('캡처 실패');
          const name =
            targets.length === 1 ? 'readiary-excerpts.png' : `readiary-excerpt-${i + 1}.png`;
          files.push(new File([blob], name, { type: 'image/png' }));
        }
        if (!cancelled) onDone(files);
      } catch (error) {
        if (cancelled) return;
        console.error('발췌집 이미지 생성 실패:', error);
        onFail('failed');
      }
    })();
    return () => {
      cancelled = true;
    };
    // 조판 중에 부모가 다시 그려져도 처음부터 다시 찍지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {mode === 'long' && (
        <div style={{ position: 'fixed', left: '-10000px', top: 0 }} aria-hidden>
          <div ref={longRef} style={{ width: 540, ...LIGHT_PALETTE }} className="bg-paper p-10">
            <ExcerptBooklet {...props} />
          </div>
        </div>
      )}
      {mode === 'cards' && (
        <div style={{ position: 'fixed', left: '-10000px', top: 0 }} aria-hidden>
          {/* 문장을 나누려고 재는 카드 — 찍지 않는다 */}
          <QuoteCard
            cardRef={probeRef}
            page={{ text: '', tier: 0, part: 1, parts: 1, number: 1, source: '' }}
          />
          {/* 표지 카드 — 카드 타이포는 화면 토큰과 무관한 고정 px (quoteSizeClass 참고) */}
          <div
            ref={(el) => {
              cardRefs.current[0] = el;
            }}
            style={{ width: 540, height: 675, ...LIGHT_PALETTE }}
            className="bg-paper p-8"
          >
            <div className="h-full w-full border border-hairline p-1.5">
              <div className="flex h-full w-full flex-col items-center justify-center border border-hairline px-8 text-center">
                <Seal>{monthly ? '달의 발췌집' : '발췌집'}</Seal>
                <h2 className="mt-5 font-serif text-[24px] font-bold leading-snug text-ink">
                  {monthly ? monthly.label : bookTitle}
                </h2>
                {author && (
                  <p className="mt-3 font-serif text-[15px] font-normal leading-[1.75] text-ink-sub">
                    {author}
                  </p>
                )}
                {!monthly && coverQuote && <CoverQuote text={coverQuote} />}
                {readingPeriod && (
                  <p className="mt-8 text-[13px] font-normal leading-5 tabular-nums text-ink-faint">
                    {readingPeriod}
                  </p>
                )}
                {monthly && <MonthlyBooks books={monthly.books} />}
              </div>
            </div>
          </div>
          {/* 문장 카드들 — 한 문장이 여러 장으로 이어질 수 있다 */}
          {cardPages?.map((page, i) => (
            <QuoteCard
              key={`${page.id}-${page.part}`}
              page={page}
              cardRef={(el) => {
                cardRefs.current[i + 1] = el;
              }}
            />
          ))}
          {/* 판권장 카드 */}
          <div
            ref={(el) => {
              cardRefs.current[(cardPages?.length ?? 0) + 1] = el;
            }}
            style={{ width: 540, height: 675, ...LIGHT_PALETTE }}
            className="bg-paper p-8"
          >
            <div className="flex h-full w-full flex-col items-center justify-center px-10 text-center">
              <p className="font-serif text-[15px] font-normal leading-[1.75] text-ink">
                {monthly ? `달의 발췌집 — ${monthly.label}` : <>『{bookTitle}』</>}
                {author ? ` — ${author}` : ''}
              </p>
              <p className="mt-3 font-serif text-[15px] font-normal leading-[1.75] text-ink-sub">
                {koreanCount(quotes.length)} 문장을 옮겨 적다
              </p>
              {readingPeriod && (
                <p className="mt-1.5 text-[13px] font-normal leading-5 tabular-nums text-ink-faint">
                  {readingPeriod}
                </p>
              )}
              <p className="mt-10 whitespace-nowrap font-sans text-seal uppercase text-ink-faint">
                READIARY
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
