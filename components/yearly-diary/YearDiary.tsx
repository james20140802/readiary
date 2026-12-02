import Link from 'next/link';
import type { DiaryYear } from '@/lib/yearly-diary/types';
import {
  diaryHref,
  diaryNeighbors,
  diarySummary,
  finishedLabel,
  isEmptyDiary,
  readingHeading,
} from '@/lib/yearly-diary/model';

interface Props {
  diary: DiaryYear;
  /** 기록이나 완독이 있는 해 목록 */
  years: number[];
  /** KST 'YYYY-MM-DD' */
  today: string;
}

const LINK_FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/** 한 해의 연표 — 책 상세의 원고 흐름(여백에 날짜, 본문에 책, 헤어라인)으로 완독한 책을 늘어놓는다. 읽기만 한다 */
export default function YearDiary({ diary, years, today }: Props) {
  const { prev, next } = diaryNeighbors(years, diary.year);
  const empty = isEmptyDiary(diary);
  const summary = diarySummary(diary);

  return (
    <div className="pb-12">
      <Link
        href="/profile"
        className={`inline-flex min-h-11 items-center font-sans text-button-sm text-ink-sub ${LINK_FOCUS}`}
      >
        ‹ 프로필
      </Link>

      <header className="mt-2 mb-6">
        <h1 data-skeleton className="font-serif text-page-title text-ink">
          {diary.year}
        </h1>
        {!empty && summary && (
          <p data-skeleton className="mt-1 font-sans text-body text-ink-sub">
            {summary}
          </p>
        )}
      </header>

      {empty ? (
        <div className="border-t border-hairline py-8">
          <p className="font-serif text-note text-ink-sub">이 해에는 남긴 기록이 없어요</p>
          <Link
            href="/profile"
            className={`mt-2 inline-flex min-h-11 items-center font-sans text-button text-accent ${LINK_FOCUS}`}
          >
            프로필로 돌아가기
          </Link>
        </div>
      ) : (
        <>
          {diary.finished.length > 0 && (
            <ol>
              {diary.finished.map((row) => (
                <li key={row.userBookId} className="border-t border-hairline">
                  <Link href={`/books/${row.bookId}`} className={`flex gap-4 py-4 ${LINK_FOCUS}`}>
                    <span
                      data-skeleton
                      className="w-[4.5rem] shrink-0 pt-1 font-sans text-caption text-ink-sub"
                    >
                      {finishedLabel(row)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span data-skeleton className="font-serif text-[20px] leading-[1.5] text-ink">
                        『{row.title}』
                      </span>
                      {row.author && (
                        <span data-skeleton className="font-sans text-caption text-ink-sub">
                          {row.author}
                        </span>
                      )}
                      {row.sentence && (
                        <span
                          data-skeleton
                          className="mt-2 line-clamp-4 whitespace-pre-wrap break-words font-serif text-quote text-ink"
                        >
                          “{row.sentence}”
                        </span>
                      )}
                      {row.closing && (
                        <span
                          data-skeleton
                          className="mt-2 line-clamp-3 whitespace-pre-wrap break-words font-serif text-[17px] leading-[1.65] text-ink-sub"
                        >
                          책 후기 — {row.closing}
                          {row.closingMore ? '…' : ''}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}

          {diary.reading.length > 0 && (
            <section className="mt-6 border-t border-hairline pt-4">
              <h2 className="font-sans text-overline text-ink-sub">
                {readingHeading(diary.year, today)}
              </h2>
              <ul className="mt-1">
                {diary.reading.map((row) => (
                  <li key={row.userBookId}>
                    <Link
                      href={`/books/${row.bookId}`}
                      className={`flex min-h-11 items-baseline gap-2 py-2 pl-[5.5rem] ${LINK_FOCUS}`}
                    >
                      <span
                        data-skeleton
                        className="min-w-0 break-words font-serif text-[18px] text-ink"
                      >
                        『{row.title}』
                      </span>
                      {row.sentenceCount > 0 && (
                        <span
                          data-skeleton
                          className="shrink-0 font-sans text-caption text-ink-sub"
                        >
                          · 문장 {row.sentenceCount}개
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {(prev !== null || next !== null) && (
        <nav
          aria-label="다른 해"
          className="mt-10 flex items-center justify-between border-t border-hairline pt-2"
        >
          {prev !== null ? (
            <Link
              href={diaryHref(prev)}
              aria-label={`${prev}년`}
              className={`inline-flex min-h-11 items-center font-sans text-button-sm text-ink-sub ${LINK_FOCUS}`}
            >
              ‹ {prev}
            </Link>
          ) : (
            <span />
          )}
          {next !== null && (
            <Link
              href={diaryHref(next)}
              aria-label={`${next}년`}
              className={`inline-flex min-h-11 items-center font-sans text-button-sm text-ink-sub ${LINK_FOCUS}`}
            >
              {next} ›
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
