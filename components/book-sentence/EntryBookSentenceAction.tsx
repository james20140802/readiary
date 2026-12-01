'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { BookMarked } from 'lucide-react';
import { toast } from 'sonner';
import { SessionExpiredError } from '@/lib/api/fetch';
import { BookSentenceSaveError, saveBookSentence } from '@/lib/book-sentence/client';
import { bookFallbackNotice } from '@/lib/book-sentence/model';

const FAILED = '문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.';

/**
 * 기록 한 장의 메뉴 줄 — 이 기록의 문장을 이 책의 문장으로 올리거나 내린다.
 * 문장이 없는 기록에는 그리지 않는다. 누르면 메뉴를 먼저 닫고(onStart), 결과는 토스트로 알린다.
 */
export default function EntryBookSentenceAction({
  entryId,
  userBookId,
  quote,
  picked,
  onStart,
  onChange,
  className,
}: {
  entryId: string;
  userBookId: string;
  quote: string | null;
  picked: boolean;
  onStart: () => void;
  /** 저장한 뒤의 상태 */
  onChange: (picked: boolean) => void;
  className?: string;
}) {
  const router = useRouter();
  const busy = useRef(false);
  if (!quote?.trim()) return null;

  const toggle = async () => {
    if (busy.current) return;
    busy.current = true;
    onStart();
    try {
      const sentence = await saveBookSentence(userBookId, picked ? null : entryId);
      onChange(!picked);
      if (picked) toast.success('이 책의 문장에서 내렸어요', undefined);
      else {
        const notice = bookFallbackNotice(sentence?.friendFallback ?? null);
        toast.success('이 책의 문장으로 골랐어요', notice ? { description: notice } : undefined);
      }
      // 이미 다녀온 책 화면이 옛 문장을 들고 있지 않게 한다
      router.refresh();
    } catch (error) {
      if (!(error instanceof SessionExpiredError)) {
        toast.error((error instanceof BookSentenceSaveError && error.userMessage) || FAILED);
      }
    } finally {
      busy.current = false;
    }
  };

  return (
    <button type="button" className={className} onClick={toggle}>
      <BookMarked size={20} strokeWidth={1.75} className="text-ink-sub" aria-hidden />
      {picked ? '이 책의 문장에서 내리기' : '이 책의 문장으로'}
    </button>
  );
}
