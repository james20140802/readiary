// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
const setAnalyticsOptOut = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/client', () => ({ createSupabaseClient: () => ({ rpc }) }));
vi.mock('@/lib/analytics/client', () => ({ setAnalyticsOptOut }));

const { default: AnalyticsSettings } = await import('../AnalyticsSettings');

function serve(optedOut: boolean, save: { error: unknown } = { error: null }) {
  rpc.mockImplementation(async (name: string) => {
    if (name === 'ensure_analytics_settings')
      return { data: [{ analytics_id: 'a', opted_out: optedOut }], error: null };
    if (name === 'set_analytics_opt_out') return { data: null, error: save.error };
    throw new Error(`unexpected ${name}`);
  });
}

beforeEach(() => {
  rpc.mockReset();
  setAnalyticsOptOut.mockReset();
});
afterEach(cleanup);

const getSwitch = () => screen.findByRole('switch', { name: /이용 분석/ });

describe('AnalyticsSettings', () => {
  it('저장된 값을 스위치에 보인다', async () => {
    serve(true);
    render(h(AnalyticsSettings));
    expect((await getSwitch()).getAttribute('aria-checked')).toBe('true');
  });

  it('켜면 저장한 뒤에 분석을 끈다', async () => {
    serve(false);
    render(h(AnalyticsSettings));
    const sw = await getSwitch();
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'));
    expect(rpc).toHaveBeenCalledWith('set_analytics_opt_out', { p_opted_out: true });
    expect(setAnalyticsOptOut).toHaveBeenCalledTimes(1);
    expect(setAnalyticsOptOut).toHaveBeenCalledWith(true);
  });

  it('다시 끄면 분석을 다시 켠다', async () => {
    serve(true);
    render(h(AnalyticsSettings));
    const sw = await getSwitch();
    fireEvent.click(sw);
    await waitFor(() => expect(setAnalyticsOptOut).toHaveBeenCalledWith(false));
    expect(sw.getAttribute('aria-checked')).toBe('false');
  });

  it('저장하지 못하면 되돌리고 알리며 분석 설정은 건드리지 않는다', async () => {
    serve(false, { error: { message: 'boom' } });
    render(h(AnalyticsSettings));
    const sw = await getSwitch();
    fireEvent.click(sw);
    expect(await screen.findByText('저장하지 못했어요. 다시 시도해 주세요.')).toBeTruthy();
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(setAnalyticsOptOut).not.toHaveBeenCalled();
  });

  it('저장하는 동안 스위치를 잠근다', async () => {
    let finish!: (v: unknown) => void;
    rpc.mockImplementation((name: string) =>
      name === 'ensure_analytics_settings'
        ? Promise.resolve({ data: [{ analytics_id: 'a', opted_out: false }], error: null })
        : new Promise((r) => (finish = r))
    );
    render(h(AnalyticsSettings));
    const sw = await getSwitch();
    fireEvent.click(sw);
    await waitFor(() => expect((sw as HTMLButtonElement).disabled).toBe(true));
    finish({ data: null, error: null });
    await waitFor(() => expect((sw as HTMLButtonElement).disabled).toBe(false));
  });

  it('불러오지 못하면 다시 시도할 수 있다', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    render(h(AnalyticsSettings));
    expect(await screen.findByText('이용 분석 설정을 불러오지 못했어요.')).toBeTruthy();
    serve(false);
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect((await getSwitch()).getAttribute('aria-checked')).toBe('false');
  });

  it('처리방침 링크를 건다', async () => {
    serve(false);
    render(h(AnalyticsSettings));
    await getSwitch();
    expect(screen.getByRole('link', { name: /개인정보처리방침/ }).getAttribute('href')).toBe(
      '/privacy'
    );
  });
});
