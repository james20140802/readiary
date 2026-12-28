// @vitest-environment jsdom
import { createElement as h, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Sheet from '../Sheet';

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  onchange: null,
  dispatchEvent: () => false,
}));
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

// Headless UI의 iOS 스크롤 잠금을 켠다
beforeEach(() => {
  vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('iPhone');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Flow() {
  const [step, setStep] = useState<'menu' | 'write'>('menu');
  return h(
    'div',
    null,
    h(Sheet, {
      open: step === 'menu',
      onClose: () => {},
      ariaLabel: '메뉴',
      children: h('button', { onClick: () => setStep('write') }, '쓰기'),
    }),
    h(Sheet, {
      open: step === 'write',
      onClose: () => {},
      ariaLabel: '글 쓰기',
      children: [
        h('textarea', { key: 't', 'aria-label': '글', style: { height: '900px' } }),
        h('p', { key: 'p' }, '짧은 안내'),
      ],
    })
  );
}
/** 막히지 않았으면 true */
const drag = (el: Element) => {
  const at = { touches: [{ clientX: 10, clientY: 10 }] };
  fireEvent.touchStart(el, at);
  return fireEvent.touchMove(el, at);
};

it('메뉴 시트가 닫히며 이어서 열린 시트에서도 긴 글을 손가락으로 넘길 수 있다', async () => {
  render(h(Flow));
  fireEvent.click(screen.getByText('쓰기'));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '메뉴' })).toBeNull(), {
    timeout: 2000,
  });
  await act(async () => {});
  const area = screen.getByLabelText('글');
  Object.defineProperty(area, 'scrollHeight', { configurable: true, value: 900 });
  Object.defineProperty(area, 'clientHeight', { configurable: true, value: 300 });
  expect(drag(area)).toBe(true);
  expect(area.style.touchAction).toBe('');
  // 넘길 것이 없는 자리와 시트 바깥은 뒤 화면이 끌려가지 않게 그대로 막는다
  expect(drag(screen.getByText('짧은 안내'))).toBe(false);
  expect(drag(document.body)).toBe(false);
});
