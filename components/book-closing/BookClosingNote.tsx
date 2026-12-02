import { shortDate } from '@/components/books/bookFormat';
import { closingDate } from '@/lib/book-closing/model';

interface Props {
  body: string;
  createdAt: string;
  /** 내 글이 나만 보기일 때 */
  isPrivate?: boolean;
}

/** 원고 끝의 덮으며 — 마진 노트(라벨·날짜)와 부리 본문. 좋아요·댓글·링크 없이 읽기만 한다 */
export default function BookClosingNote({ body, createdAt, isPrivate = false }: Props) {
  return (
    <section
      aria-label="책 후기"
      className="mt-6 grid grid-cols-1 gap-y-2 border-t border-hairline py-[22px] lg:grid-cols-[64px_minmax(0,1fr)] lg:gap-x-5 lg:py-7"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 self-start lg:flex-col">
        <span className="font-sans text-overline text-ink-sub">책 후기</span>
        <span className="font-mono text-[14px] font-medium leading-[1.5] text-ink-sub">
          {shortDate(closingDate(createdAt))}
        </span>
        {isPrivate && <span className="font-sans text-caption text-ink-sub">나만 보기</span>}
      </div>
      <p className="whitespace-pre-wrap break-words font-serif text-[20px] leading-[1.65] text-ink">
        {body}
      </p>
    </section>
  );
}
