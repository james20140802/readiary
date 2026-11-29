import { apiFetch } from '@/lib/api/fetch';
import type { OwnBookSentence } from './types';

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
  if (!response.ok) throw new Error('book sentence save failed');
  const body = (await response.json()) as { sentence: OwnBookSentence };
  return body.sentence;
}
