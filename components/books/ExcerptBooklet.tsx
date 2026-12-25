import Seal from '@/components/ui/Seal';
import { SITE_DOMAIN } from '@/lib/site';
import { formatReadingPeriod } from '@/lib/dates';
import { koreanCount } from '@/lib/monthly-excerpt/korean-count';

export interface ExcerptBookletProps {
  bookTitle: string;
  author: string | null;
  /** bookTitle: 여러 책을 묶을 때(달의 발췌집) 문장마다 붙는 책 이름 */
  quotes: { id: string; date: string; quote: string; bookTitle?: string; bookKey?: string }[];
  /** 읽기 기간 계산용 — 인용 없는 기록의 날짜도 포함한 전체 */
  entryDates: string[];
  /** 있으면 달의 발췌집으로 조판한다 — 표지에 달과 책, 판권에 달. 없으면 책별 발췌집 그대로 */
  monthly?: {
    label: string;
    books: { title: string; count: number }[];
    /** 내보낼 문장을 골랐을 때 그 문장들로 표지의 책별 문장 수를 다시 센다 */
    booksFor?: (quoteIds: string[]) => { title: string; count: number }[];
  };
  /** 이 책의 문장 — 책별 발췌집 표지에 지은이와 읽은 기간 사이로 놓는다. 달의 발췌집(monthly)에서는 그리지 않는다 */
  coverQuote?: string | null;
}

// 우리말 셈은 lib로 옮겼다. 기존 import 경로를 위해 다시 내보낸다.
export { koreanCount };

/**
 * 발췌집 소책자 — 완독의 보상으로 받는 작은 시집.
 * 이중 hairline 액자 표지, 잉크 번호가 달린 문장들, 끝에는 판권장.
 * 화면과 이미지 내보내기가 같은 조판을 공유한다.
 */
export default function ExcerptBooklet({
  bookTitle,
  author,
  quotes,
  entryDates,
  monthly,
  coverQuote,
}: ExcerptBookletProps) {
  const readingPeriod = formatReadingPeriod(entryDates);

  return (
    <div>
      {/* 표지 — 이중 hairline 액자 */}
      <section className="border border-hairline p-1.5">
        <div className="flex flex-col items-center border border-hairline px-6 py-14 text-center sm:py-16">
          <Seal>{monthly ? '달의 발췌집' : '발췌집'}</Seal>
          <h1 className="mt-5 font-serif text-page-title font-bold leading-snug text-ink">
            {monthly ? monthly.label : bookTitle}
          </h1>
          {author && <p className="mt-3 font-serif text-body text-ink-sub">{author}</p>}
          {!monthly && coverQuote && <CoverQuote text={coverQuote} />}
          {readingPeriod && (
            <p className="mt-8 text-caption tabular-nums text-ink-faint">{readingPeriod}</p>
          )}
          {monthly && <MonthlyBooks books={monthly.books} />}
        </div>
      </section>

      {quotes.length > 0 ? (
        <>
          {/* 본문 — 번호가 달린 문장들 */}
          <div className="space-y-14 py-14">
            {quotes.map((q, i) => (
              <figure key={q.id} className="text-center">
                <div aria-hidden className="font-serif text-caption tabular-nums text-accent">
                  {i + 1}
                </div>
                <blockquote className="mt-3 whitespace-pre-wrap font-serif text-quote text-ink">
                  {q.quote}
                </blockquote>
                {q.bookTitle && (
                  <figcaption className="mt-3 font-serif text-caption text-ink-sub">
                    {q.bookTitle}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>

          {/* 판권장 */}
          <footer className="border-t border-hairline pb-4 pt-10 text-center">
            <p className="font-serif text-body text-ink">
              {monthly ? `달의 발췌집 — ${monthly.label}` : <>『{bookTitle}』</>}
              {author ? ` — ${author}` : ''}
            </p>
            <p className="mt-2 font-serif text-body text-ink-sub">
              {koreanCount(quotes.length)} 문장을 옮겨 적다
            </p>
            {readingPeriod && (
              <p className="mt-1 text-caption tabular-nums text-ink-faint">{readingPeriod}</p>
            )}
            <p className="mt-8 whitespace-nowrap font-sans text-seal uppercase text-ink-faint">
              READIARY
            </p>
            <p className="mt-0.5 whitespace-nowrap font-sans text-[11px] leading-4 tracking-[0.02em] text-ink-faint">
              {SITE_DOMAIN}
            </p>
          </footer>
        </>
      ) : (
        <p className="py-12 text-center font-serif text-caption text-ink-faint">
          옮겨 적은 문장이 없어요. 기록의 생각들은 책 상세에서 다시 볼 수 있어요.
        </p>
      )}
    </div>
  );
}

/** 달의 발췌집 표지의 책 목록 — 이미지에 찍히므로 글자 크기를 고정한다 */
export function MonthlyBooks({ books }: { books: { title: string; count: number }[] }) {
  return (
    <ul className="mt-8 w-full max-w-[340px] border-t border-hairline pt-3 text-left">
      {books.map((b, i) => (
        <li key={`${i}-${b.title}`} className="flex justify-between gap-3 leading-[1.9]">
          <span className="min-w-0 truncate font-serif text-[15px] font-semibold text-ink">
            {b.title}
          </span>
          <span className="flex-none font-sans text-[14px] font-medium text-ink-sub">
            {b.count}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 표지의 이 책의 문장 — 이미지에 찍히므로 글자 크기를 고정하고, 길면 줄을 접는다 */
export function CoverQuote({ text }: { text: string }) {
  return (
    <blockquote className="mt-6 line-clamp-6 w-full max-w-[340px] whitespace-pre-wrap break-words font-serif text-[16px] font-normal leading-[1.75] text-ink">
      {text}
    </blockquote>
  );
}
