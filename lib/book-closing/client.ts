import { apiFetch } from '@/lib/api/fetch';
import type { OwnBookClosing } from './types';

/** 저장·삭제 실패 — userMessage는 서버가 독자에게 보이라고 준 문구(400)이고, 없으면 null이다 */
export class BookClosingSaveError extends Error {
  constructor(readonly userMessage: string | null) {
    super('book closing save failed');
  }
}

async function send(
  method: 'PUT' | 'DELETE',
  payload: Record<string, unknown>
): Promise<OwnBookClosing> {
  const response = await apiFetch('/api/book-closings', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    // 400만 독자에게 보일 문구다 — 500은 내부 사정이라 호출하는 쪽의 기본 문구를 쓴다
    const body =
      response.status === 400
        ? ((await response.json().catch(() => null)) as { error?: unknown } | null)
        : null;
    throw new BookClosingSaveError(typeof body?.error === 'string' ? body.error : null);
  }
  const body = (await response.json()) as { closing: OwnBookClosing };
  return body.closing;
}

/** 덮으며를 남기거나 고친다. 실패하면 throw — SessionExpiredError는 그대로 던진다. */
export function saveBookClosing(
  userBookId: string,
  body: string,
  isPrivate: boolean
): Promise<OwnBookClosing> {
  return send('PUT', { userBookId, body, isPrivate });
}

/** 덮으며를 지운다. 실패하면 throw — SessionExpiredError는 그대로 던진다. */
export function deleteBookClosing(userBookId: string): Promise<OwnBookClosing> {
  return send('DELETE', { userBookId });
}
