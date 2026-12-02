import Link from 'next/link';
import type { DiaryYear } from '@/lib/yearly-diary/types';
import BookCover from '@/components/books/BookCover';
import TimelineReveal from './TimelineReveal';
import st from './diary.module.css';
import {
  diaryHref,
  diaryNeighbors,
  diarySummary,
  isEmptyDiary,
  readingHeading,
  timelineMarks,
} from '@/lib/yearly-diary/model';

interface Props {
  diary: DiaryYear;
  /** 기록이나 완독이 있는 해 목록 */
  years: number[];
  /** KST 'YYYY-MM-DD' */
  today: string;
  /** false면 줄을 드러내는 움직임 없이 그린다(불러오는 동안의 자리용 화면) */
  animate?: boolean;
}

const LINK_FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/** 한 해의 연표 — 일기장의 여백선을 시간의 축으로 삼아, 여백에 달과 날, 선 위에 점, 오른쪽에 표지와 책을 놓는다. 읽기만 한다 */
export default function YearDiary({ diary, years, today, animate = true }: Props) {
  const { prev, next } = diaryNeighbors(years, diary.year);
  const empty = isEmptyDiary(diary);
  const summary = diarySummary(diary);
  const marks = timelineMarks(diary.finished);
  const List = animate ? TimelineReveal : 'ol';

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
            <List>
              {diary.finished.map((row, i) => (
                <li key={row.userBookId} className={st.row}>
                  <span aria-hidden="true" className={st.rail} />
                  <span aria-hidden="true" className={st.dot} />
                  <Link
                    href={`/books/${row.bookId}`}
                    className={`col-span-3 grid grid-cols-subgrid py-5 ${st.link} ${LINK_FOCUS}`}
                  >
                    <span
                      className={`flex flex-col items-end pt-[0.2rem] font-sans text-caption ${st.date}`}
                    >
                      {marks[i].month && (
                        <span data-skeleton className="text-ink">
                          {marks[i].month}
                        </span>
                      )}
                      {marks[i].day && (
                        <span data-skeleton className="text-ink-sub">
                          {marks[i].day}
                        </span>
                      )}
                    </span>
                    <span aria-hidden="true" />
                    <span className={`flex min-w-0 flex-col ${st.body}`}>
                      <span className="flex items-start gap-3">
                        <BookCover
                          title={row.title}
                          coverUrl={row.coverUrl}
                          shadow="none"
                          sizes="48px"
                          titleSize={8}
                          className={`w-12 shrink-0 ${st.flat} ${st.cover}`}
                        />
                        <span className="flex min-w-0 flex-col pt-0.5">
                          <span
                            data-skeleton
                            className="break-words font-serif text-[20px] leading-[1.45] text-ink"
                          >
                            『{row.title}』
                          </span>
                          {row.author && (
                            <span data-skeleton className="font-sans text-caption text-ink-sub">
                              {row.author}
                            </span>
                          )}
                        </span>
                      </span>
                      {row.sentence && (
                        <span
                          data-skeleton
                          className="mt-3 line-clamp-4 whitespace-pre-wrap break-words font-serif text-note text-ink"
                        >
                          “{row.sentence}”
                        </span>
                      )}
                      {row.closing && (
                        <span
                          data-skeleton
                          className="mt-2 line-clamp-3 whitespace-pre-wrap break-words font-serif text-[16px] leading-[1.65] text-ink-sub"
                        >
                          책 후기 — {row.closing}
                          {row.closingMore ? '…' : ''}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </List>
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
                      className={`flex min-h-11 items-center gap-3 py-2 ${st.link} ${LINK_FOCUS}`}
                    >
                      <BookCover
                        title={row.title}
                        coverUrl={row.coverUrl}
                        shadow="none"
                        sizes="32px"
                        titleSize={6}
                        className={`w-8 shrink-0 ${st.flat} ${st.cover}`}
                      />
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
