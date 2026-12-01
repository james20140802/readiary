// @vitest-environment jsdom
import { createElement as h, type ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/supabase/client', () => ({ createSupabaseClient: () => ({}) }));
vi.mock('@/components/ui/Sheet', () => ({
  default: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? h('div', { role: 'dialog' }, children) : null,
}));

const { default: UnfinishBookSheet } = await import('../UnfinishBookSheet');

afterEach(cleanup);

const base = { open: true, onClose: vi.fn(), userBookId: 'ub', onUnfinish: vi.fn() };

describe('완독 취소 시트', () => {
  it('덮으며가 있을 때만 보관된다고 알린다', () => {
    render(h(UnfinishBookSheet, { ...base, hasClosing: true }));
    expect(screen.getByText(/덮으며 남긴 글은 보관돼요\./)).toBeTruthy();
    cleanup();
    render(h(UnfinishBookSheet, base));
    expect(screen.queryByText(/덮으며 남긴 글은 보관돼요/)).toBeNull();
  });
});
