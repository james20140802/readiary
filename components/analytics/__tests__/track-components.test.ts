// @vitest-environment jsdom
import { createElement as h, StrictMode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics/client', () => ({ track }));

const { default: TrackOnMount } = await import('../TrackOnMount');
const { default: TrackLink } = await import('../TrackLink');

afterEach(() => {
  cleanup();
  track.mockReset();
});

describe('TrackOnMount', () => {
  it('리렌더해도 한 번만 센다', () => {
    const event = { name: 'landing_viewed' } as const;
    const { rerender } = render(h(TrackOnMount, { event }));
    rerender(h(TrackOnMount, { event: { name: 'landing_viewed' } }));
    rerender(h(TrackOnMount, { event }));
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ name: 'landing_viewed' });
  });

  it('StrictMode의 이중 실행에도 한 번만 센다', () => {
    render(
      h(
        StrictMode,
        null,
        h(TrackOnMount, { event: { name: 'monthly_excerpt_opened', owner: 'mine' } })
      )
    );
    expect(track).toHaveBeenCalledTimes(1);
  });
});

describe('TrackLink', () => {
  it('누르면 한 번 세고 이동을 막지 않으며 속성을 그대로 전한다', () => {
    const onClick = vi.fn();
    render(
      h(
        TrackLink,
        {
          href: '/signup',
          event: { name: 'start_clicked', position: 'hero' },
          'aria-label': '시작',
          className: 'x',
          onClick,
        },
        '기록 시작하기'
      )
    );
    const link = screen.getByRole('link', { name: '시작' });
    expect(link.getAttribute('href')).toBe('/signup');
    expect(link.className).toBe('x');
    const notPrevented = fireEvent.click(link);
    expect(notPrevented).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ name: 'start_clicked', position: 'hero' });
  });
});
