import Link from 'next/link';
import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import BookCover from '@/components/books/BookCover';
import { diaryHref, diarySummary } from '@/lib/yearly-diary/model';
import type { DiaryShelfYear } from '@/lib/yearly-diary/types';
import st from './diary.module.css';

/** 한 줄에 늘어놓는 표지 수 — 넘치면 +N으로 적는다 */
const MAX_COVERS = 5;

interface DiaryYearListProps {
  /** null이면 해 목록을 읽지 못한 것 — 비어 있어도 아무것도 그리지 않는다 */
  years: DiaryShelfYear[] | null;
  headingClassName: string;
  captionClassName: string;
}

/** 프로필 일기장 장의 해마다 일기장 — 해마다 한 줄, 그 해에 다 읽은 책의 표지를 늘어놓고 연표로 보낸다 */
export default function DiaryYearList({
  years,
  headingClassName,
  captionClassName,
}: DiaryYearListProps) {
  if (!years || years.length === 0) return null;
  return (
    <>
      <h2 className={headingClassName}>해마다 일기장</h2>
      <p className={clsx(captionClassName, 'mt-1.5')}>한 해에 다 읽은 책을 차례로</p>
      <ul className="mt-3 border-b border-hairline">
        {years.map((y) => {
          const summary = diarySummary(y);
          const covers = y.covers.slice(0, MAX_COVERS);
          const more = y.bookCount - covers.length;
          return (
            <li key={y.year} className="border-t border-hairline">
              <Link
                href={diaryHref(y.year)}
                aria-label={summary ? `${y.year}년, ${summary}` : `${y.year}년`}
                className={clsx(
                  'flex min-h-[72px] items-center gap-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                  st.year
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-serif text-[28px] font-semibold leading-[1.2] text-ink">
                    {y.year}
                  </span>
                  {summary && (
                    <span className="font-sans text-caption text-ink-sub">{summary}</span>
                  )}
                </span>
                {covers.length > 0 && (
                  <span aria-hidden="true" className="flex shrink-0 items-center">
                    {covers.map((c, i) => (
                      <BookCover
                        key={i}
                        title={c.title}
                        coverUrl={c.coverUrl}
                        shadow="none"
                        sizes="32px"
                        titleSize={5}
                        className={clsx('w-8', st.stacked, i > 0 && '-ml-2.5')}
                      />
                    ))}
                    {more > 0 && (
                      <span className="ml-1.5 font-sans text-caption text-ink-sub">+{more}</span>
                    )}
                  </span>
                )}
                <ChevronRight
                  aria-hidden="true"
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0 text-ink-faint"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
