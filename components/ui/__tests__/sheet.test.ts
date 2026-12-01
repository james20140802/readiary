// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Sheet from '../Sheet';

// jsdom에는 matchMedia·ResizeObserver가 없다 — 모바일 폭으로 흉내 낸다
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

afterEach(cleanup);

describe('Sheet', () => {
  it('제목과 닫기, 닫기를 누르면 onClose', () => {
    const onClose = vi.fn();
    render(h(Sheet, { open: true, onClose, title: '책 고르기', children: h('p', null, '내용') }));
    expect(screen.getByRole('dialog', { name: '책 고르기' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('Esc로 닫는다', () => {
    const onClose = vi.fn();
    render(
      h(Sheet, { open: true, onClose, title: '책 고르기', children: h('button', null, '안') })
    );
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
  it('제목이 없으면 ariaLabel이 대화상자 이름이 된다', () => {
    render(
      h(Sheet, {
        open: true,
        onClose: () => {},
        ariaLabel: '기록 남기기',
        children: h('p', null, '내용'),
      })
    );
    expect(screen.getByRole('dialog', { name: '기록 남기기' })).toBeTruthy();
  });
  it('닫혀 있으면 그리지 않는다', () => {
    render(h(Sheet, { open: false, onClose: () => {}, title: 'x', children: 'y' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Sheet onAfterClose', () => {
  const setup = (onAfterClose: () => void) => {
    const trigger = document.createElement('button');
    trigger.textContent = '열기';
    const target = document.createElement('button');
    target.textContent = '다음 자리';
    document.body.append(trigger, target);
    trigger.focus();
    const view = render(
      h(Sheet, {
        open: true,
        onClose: () => {},
        ariaLabel: '메뉴',
        onAfterClose,
        children: h('button', null, '안'),
      })
    );
    const close = () =>
      view.rerender(
        h(Sheet, {
          open: false,
          onClose: () => {},
          ariaLabel: '메뉴',
          onAfterClose,
          children: h('button', null, '안'),
        })
      );
    return {
      trigger,
      target,
      close,
      done: () => {
        trigger.remove();
        target.remove();
      },
    };
  };

  it('열기만 하면 부르지 않는다', async () => {
    const onAfterClose = vi.fn();
    const { done } = setup(onAfterClose);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onAfterClose).not.toHaveBeenCalled();
    done();
  });

  it('다 닫히고 초점 되돌리기가 끝난 뒤에 부른다 — 거기서 옮긴 초점을 시트가 도로 가져가지 않는다', async () => {
    let target: HTMLElement | null = null;
    const onAfterClose = vi.fn(() => target?.focus());
    const s = setup(onAfterClose);
    target = s.target;
    s.close();
    await waitFor(() => expect(onAfterClose).toHaveBeenCalledTimes(1), { timeout: 2000 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(s.target);
    s.done();
  });
});
