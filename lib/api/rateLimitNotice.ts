import { toast } from 'sonner';

/**
 * 횟수 제한(429)으로 거절된 응답이면 서버가 적어 준 안내를 토스트로 띄우고 true.
 * 낙관적으로 먼저 바꾼 화면(좋아요 등)을 되돌리기 전에 부른다.
 */
export async function toastIfRateLimited(response: Response): Promise<boolean> {
  if (response.status !== 429) return false;
  const data = await response.json().catch(() => null);
  toast(typeof data?.error === 'string' ? data.error : '잠시 뒤에 다시 해 주세요.');
  return true;
}
