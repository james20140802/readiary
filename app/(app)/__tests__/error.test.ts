// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import ProtectedError from '../error';
import TodayRouteError from '../today/error';

afterEach(() => {
  cleanup();
  refresh.mockClear();
});

describe('다시 시도', () => {
  it('보호 구역 오류 화면은 서버 결과를 새로 받고 reset도 부른다', () => {
    const reset = vi.fn();
    render(h(ProtectedError, { reset }));
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('오늘 오류 화면도 같다', () => {
    const reset = vi.fn();
    render(h(TodayRouteError, { reset }));
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
