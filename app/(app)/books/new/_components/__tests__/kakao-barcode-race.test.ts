// @vitest-environment jsdom
import { createElement as h } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api/fetch';
import { BookSearchError, searchBook } from '@/lib/books/searchBook';
import KakaoBookSearchForm from '../KakaoBookSearchForm';

const submit = vi.hoisted(() => vi.fn());

// 바코드 버튼은 콜백만 잡아 두고, 읽기 시작·끝을 테스트가 직접 일으킨다
const barcode: {
  onStart?: () => void;
  onIsbn?: (isbn: string) => void;
} = {};
vi.mock('@/components/books/BarcodeSearchButton', () => ({
  default: (props: { onStart?: () => void; onIsbn: (isbn: string) => void }) => {
    barcode.onStart = props.onStart;
    barcode.onIsbn = props.onIsbn;
    return null;
  },
}));
vi.mock('@/lib/books/searchBook', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/books/searchBook')>()),
  searchBook: vi.fn(),
}));
vi.mock('@/lib/api/fetch', () => ({
  apiFetch: vi.fn(),
  SessionExpiredError: class SessionExpiredError extends Error {},
}));
vi.mock('@/hooks/useCreationSubmission', () => ({
  useCreationSubmission: () => ({
    accountId: 'me',
    ready: true,
    snapshot: null,
    error: null,
    submit,
  }),
}));
vi.mock('@/hooks/usePrefetchDestination', () => ({ usePrefetchDestination: () => {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const book = (title: string, isbn: string) => ({
  title,
  authors: ['지은이'],
  publisher: '출판사',
  thumbnail: '',
  isbn,
  contents: '',
  datetime: '2021-01-01T00:00:00.000+09:00',
  url: `https://example.com/${isbn}`,
});

// jsdom에는 scrollIntoView가 없다 — 고른 책으로 스크롤하는 부분만 비운다
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => {
  cleanup();
  vi.mocked(searchBook).mockReset();
  vi.mocked(apiFetch).mockReset();
});

async function searchFor(title: string, isbn: string) {
  vi.mocked(searchBook).mockResolvedValueOnce([book(title, isbn)]);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: title } });
  fireEvent.submit(screen.getByRole('searchbox').closest('form')!);
  await screen.findByRole('button', { name: new RegExp(title) });
}

describe('바코드를 읽는 사이 사용자가 다른 책을 골랐을 때', () => {
  it('늦게 온 바코드 결과는 고른 책을 바꾸지 않는다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ totalPages: 300 })));
    render(h(KakaoBookSearchForm));
    await searchFor('먼저 찾은 책', '9788936434267');

    act(() => barcode.onStart?.());
    fireEvent.click(screen.getByRole('button', { name: /먼저 찾은 책/ }));
    await screen.findByRole('button', { name: '책장에 꽂기' });

    vi.mocked(searchBook).mockResolvedValueOnce([book('바코드 책', '9791160407273')]);
    await act(async () => barcode.onIsbn!('9791160407273'));

    expect(searchBook).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('searchbox')).toHaveProperty('value', '먼저 찾은 책');
    expect(screen.getByRole('button', { name: /먼저 찾은 책/, pressed: true })).toBeTruthy();
  });

  it('아무것도 하지 않았으면 한 권뿐인 결과를 바로 고른다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ totalPages: 300 })));
    render(h(KakaoBookSearchForm));

    act(() => barcode.onStart?.());
    vi.mocked(searchBook).mockResolvedValueOnce([book('바코드 책', '9791160407273')]);
    await act(async () => barcode.onIsbn!('9791160407273'));

    expect(screen.getByRole('searchbox')).toHaveProperty('value', '9791160407273');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /바코드 책/, pressed: true })).toBeTruthy()
    );
  });
});

describe('등록 요청의 source', () => {
  // 쪽수 조회가 늦게 끝나는 기기(느린 CI)를 흉내 낸다 — 그동안 등록 버튼은 보이지만 눌리지 않는다
  const slowPages = () =>
    vi
      .mocked(apiFetch)
      .mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(() => resolve(new Response(JSON.stringify({ totalPages: 300 }))), 30)
          )
      );
  const register = async () => {
    const button = await screen.findByRole('button', { name: '책장에 꽂기' });
    await waitFor(() => expect(button).toHaveProperty('disabled', false));
    fireEvent.click(button);
    await waitFor(() => expect(submit).toHaveBeenCalled());
    return submit.mock.calls[0][0];
  };

  it('바코드로 찾은 책은 barcode', async () => {
    submit.mockReset().mockResolvedValue(null);
    slowPages();
    render(h(KakaoBookSearchForm));
    act(() => barcode.onStart?.());
    vi.mocked(searchBook).mockResolvedValueOnce([book('바코드 책', '9791160407273')]);
    await act(async () => barcode.onIsbn!('9791160407273'));
    expect((await register()).source).toBe('barcode');
  });

  it('직접 검색해 고른 책은 search', async () => {
    submit.mockReset().mockResolvedValue(null);
    slowPages();
    render(h(KakaoBookSearchForm));
    await searchFor('검색한 책', '9788936434267');
    fireEvent.click(screen.getByRole('button', { name: /검색한 책/ }));
    expect((await register()).source).toBe('search');
  });
});

describe('책 검색 실패 안내', () => {
  it('횟수 제한이면 서버가 적어 준 안내를 보여 준다', async () => {
    vi.mocked(searchBook).mockRejectedValue(
      new BookSearchError('검색 실패: 429', '오늘은 책을 너무 많이 찾았어요. 내일 다시 해 주세요.')
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(h(KakaoBookSearchForm));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '한강' } });
    fireEvent.submit(screen.getByRole('searchbox').closest('form')!);
    expect(
      await screen.findByText('오늘은 책을 너무 많이 찾았어요. 내일 다시 해 주세요.')
    ).toBeTruthy();
  });

  it('그 밖의 실패는 지금처럼 다시 찾아 달라고 한다', async () => {
    vi.mocked(searchBook).mockRejectedValue(new Error('검색 실패: 502'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(h(KakaoBookSearchForm));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '한강' } });
    fireEvent.submit(screen.getByRole('searchbox').closest('form')!);
    expect(await screen.findByText('찾지 못했어요. 잠시 뒤에 다시 찾아 주세요.')).toBeTruthy();
  });
});
