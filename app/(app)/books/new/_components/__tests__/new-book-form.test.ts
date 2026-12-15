// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NewBookForm from '../NewBookForm';

const submit = vi.hoisted(() => vi.fn());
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

afterEach(cleanup);

describe('직접 등록 요청', () => {
  it("source: 'manual'을 보낸다", async () => {
    submit.mockResolvedValue(null);
    const { container } = render(h(NewBookForm));
    const inputs = container.querySelectorAll('input');
    fireEvent.change(inputs[0], { target: { value: '제목' } });
    fireEvent.change(inputs[1], { target: { value: '지은이' } });
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0][0]).toMatchObject({ title: '제목', source: 'manual' });
    expect(screen).toBeTruthy();
  });
});
