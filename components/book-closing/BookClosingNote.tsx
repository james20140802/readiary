import { shortDate } from '@/components/books/bookFormat';
import LineClamp from '@/components/ui/LineClamp';
import { closingDate } from '@/lib/book-closing/model';

interface Props {
  body: string;
  createdAt: string;
  /** 내 글이 나만 보기일 때 */
  isPrivate?: boolean;
}

/** 원고 맨 위의 책 후기 — 라벨·날짜(·나만 보기)를 한 줄에, 부리 본문을 그 아래에. 길면 8줄에서 접고 펼친다. 좋아요·댓글·링크 없이 읽기만 한다 */
export default function BookClosingNote({ body, createdAt, isPrivate = false }: Props) {
  return (
    <section aria-label="책 후기" className="mb-6 flex flex-col">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-sans text-overline text-ink-sub">책 후기</span>
        <span className="font-mono text-[14px] font-medium leading-[1.5] text-ink-sub">
          {shortDate(closingDate(createdAt))}
        </span>
        {isPrivate && <span className="font-sans text-caption text-ink-sub">나만 보기</span>}
      </div>
      <LineClamp
        lines={8}
        className="mt-2 whitespace-pre-wrap break-words font-serif text-[20px] leading-[1.65] text-ink"
      >
        {body}
      </LineClamp>
    </section>
  );
}
