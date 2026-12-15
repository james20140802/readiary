// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const track = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({
  updated: [] as { id: string }[],
  current: { is_finished: false },
}));
vi.mock('@/lib/analytics/client', () => ({ track }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/supabase/client', () => ({
  createSupabaseClient: () => ({
    from: () => ({
      update: () => ({
        eq: () => ({
          not: () => ({ select: async () => ({ data: state.updated, error: null }) }),
        }),
      }),
      select: () => ({ eq: () => ({ single: async () => ({ data: state.current }) }) }),
    }),
  }),
}));

const { default: MarkAsFinishedButton } = await import('../MarkAsFinishedButton');

afterEach(() => {
  cleanup();
  track.mockReset();
});

async function press(totalPages: number | null | undefined) {
  const onFinish = vi.fn();
  render(h(MarkAsFinishedButton, { userBookId: 'b1', onFinish, totalPages }));
  fireEvent.click(screen.getByRole('button'));
  await waitFor(() => expect(onFinish).toHaveBeenCalled());
}

describe('완독 이벤트', () => {
  it('새로 완독하면 쪽수를 아는 책으로 한 번 센다', async () => {
    state.updated = [{ id: 'b1' }];
    await press(300);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ name: 'book_finished', has_total_pages: true });
  });

  it('쪽수를 모르는 책은 has_total_pages false', async () => {
    state.updated = [{ id: 'b1' }];
    await press(null);
    expect(track).toHaveBeenCalledWith({ name: 'book_finished', has_total_pages: false });
  });

  it('이미 완독인 책(쓰기 결과 0행)은 세지 않는다', async () => {
    state.updated = [];
    state.current = { is_finished: true };
    await press(300);
    expect(track).not.toHaveBeenCalled();
  });
});
