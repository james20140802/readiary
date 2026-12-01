import { apiFetch } from '@/lib/api/fetch';
import type { OwnBookSentence } from './types';

/** 저장 실패 — userMessage는 서버가 독자에게 보이라고 준 문구(400)이고, 없으면 null이다 */
export class BookSentenceSaveError extends Error {
  constructor(readonly userMessage: string | null) {
    super('book sentence save failed');
  }
}

/** 이 책의 문장을 고르거나(entryId) 자동으로 되돌린다(null). 실패하면 throw — SessionExpiredError는 그대로 던진다. */
export async function saveBookSentence(
  userBookId: string,
  entryId: string | null
): Promise<OwnBookSentence> {
  const response = await apiFetch('/api/book-sentences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userBookId, entryId }),
  });
  if (!response.ok) {
    // 400만 독자에게 보일 문구다 — 500은 내부 사정이라 호출하는 쪽의 기본 문구를 쓴다
    const body =
      response.status === 400
        ? ((await response.json().catch(() => null)) as { error?: unknown } | null)
        : null;
    throw new BookSentenceSaveError(typeof body?.error === 'string' ? body.error : null);
  }
  const body = (await response.json()) as { sentence: OwnBookSentence };
  return body.sentence;
}
