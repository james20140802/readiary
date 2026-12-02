import { SkeletonScope, filler } from '@/components/ui/Skeleton';
import type { DiaryYear } from '@/lib/yearly-diary/types';
import YearDiary from './YearDiary';

const DIARY: DiaryYear = {
  year: 2026,
  bookCount: 7,
  sentenceCount: 132,
  finished: [0, 1, 2].map((i) => ({
    userBookId: `skeleton-${i}`,
    bookId: `skeleton-${i}`,
    title: filler(8),
    author: filler(3),
    finishedOn: '2026-04-02',
    month: 4,
    sentence: filler(40),
    closing: i === 0 ? filler(50) : null,
    closingMore: false,
  })),
  reading: [{ userBookId: 'skeleton-r', bookId: 'skeleton-r', title: filler(6), sentenceCount: 9 }],
};

/** 연표를 불러오는 동안 — 실제 화면을 자리용 책으로 그린다 */
export default function YearDiarySkeleton() {
  return (
    <SkeletonScope label="일기장을 펼치는 중">
      <YearDiary diary={DIARY} years={[]} today="2026-12-02" animate={false} />
    </SkeletonScope>
  );
}
