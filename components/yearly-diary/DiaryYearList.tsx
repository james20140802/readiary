import { Fragment } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { diaryHref } from '@/lib/yearly-diary/model';

// 프로필(MeView)의 TEXT_LINK와 같은 글자 문법
const YEAR_LINK =
  'font-sans text-button-sm text-accent underline-offset-4 hover:underline inline-flex min-h-11 items-center';

interface DiaryYearListProps {
  /** null이면 해 목록을 읽지 못한 것 — 비어 있어도 아무것도 그리지 않는다 */
  years: number[] | null;
  headingClassName: string;
  captionClassName: string;
}

/** 프로필 일기장 장의 해마다 일기장 — 해마다 그 해의 연표로 가는 링크 */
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
      <div className="mt-2 flex flex-wrap items-center gap-x-2">
        {years.map((year, i) => (
          <Fragment key={year}>
            {i > 0 && (
              <span aria-hidden="true" className="font-sans text-ink-faint">
                ·
              </span>
            )}
            <Link href={diaryHref(year)} aria-label={`${year}년`} className={YEAR_LINK}>
              {year}
            </Link>
          </Fragment>
        ))}
      </div>
    </>
  );
}
