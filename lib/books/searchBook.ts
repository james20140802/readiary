import { apiFetch } from '@/lib/api/fetch';
import { KakaoBookSearchResponse } from '@/types/kakao';
import { originalCoverUrl } from './coverUrl';

/** 검색 실패. `notice`가 있으면 화면에 그대로 보여 줄 안내다(예: 횟수 제한) */
export class BookSearchError extends Error {
  constructor(
    message: string,
    readonly notice: string | null
  ) {
    super(message);
    this.name = 'BookSearchError';
  }
}

export async function searchBook(query: string) {
  const res = await apiFetch(`/api/books/search?q=${encodeURIComponent(query)}`);

  if (!res.ok) {
    // 횟수 제한(429)은 서버가 적어 준 안내를 그대로 보여 준다
    const data = res.status === 429 ? await res.json().catch(() => null) : null;
    throw new BookSearchError(`검색 실패: ${res.status}`, data?.error ?? null);
  }

  const data: KakaoBookSearchResponse = await res.json();

  // Kakao 응답 포맷 맞춰서 정리
  return data.documents.map((doc) => ({
    title: doc.title,
    authors: doc.authors,
    publisher: doc.publisher,
    // 고를 때부터 원본 표지를 보여 준다(썸네일은 120px이라 흐리다)
    thumbnail: originalCoverUrl(doc.thumbnail),
    isbn: doc.isbn,
    contents: doc.contents,
    datetime: doc.datetime,
    url: doc.url,
  }));
}
