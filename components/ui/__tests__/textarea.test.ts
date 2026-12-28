// @vitest-environment jsdom
import { createElement as h, createRef, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Textarea } from '../Textarea';

afterEach(cleanup);

function Controlled({ initial = '' }: { initial?: string }) {
  const [v, setV] = useState(initial);
  return h(Textarea, {
    'aria-label': '글',
    autoGrow: true,
    value: v,
    onChange: (e) => setV(e.target.value),
  });
}

describe('Textarea autoGrow', () => {
  it('손잡이 없이 쓴 만큼 늘어나고, 지우면 줄어든다', () => {
    render(h(Controlled));
    const area = screen.getByLabelText('글') as HTMLTextAreaElement;
    expect(area.className).toContain('resize-none');
    let sh = 180;
    Object.defineProperty(area, 'scrollHeight', { configurable: true, get: () => sh });
    fireEvent.change(area, { target: { value: '여러\n줄' } });
    expect(area.style.height).toBe('180px');
    sh = 90;
    fireEvent.change(area, { target: { value: '짧게' } });
    expect(area.style.height).toBe('90px');
  });

  it('바깥에서 넘긴 ref도 그대로 받는다', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(h(Textarea, { 'aria-label': '글', autoGrow: true, ref, defaultValue: '' }));
    expect(ref.current).toBe(screen.getByLabelText('글'));
  });

  it('아직 배치되지 않아 높이를 잴 수 없으면(시트가 막 열릴 때) 0으로 고정하지 않는다', () => {
    render(h(Controlled, { initial: '' }));
    const area = screen.getByLabelText('글') as HTMLTextAreaElement;
    // jsdom처럼 배치 전에는 scrollHeight가 0이다
    expect(area.style.height).not.toBe('0px');
  });

  it('칸이 배치되거나 폭이 바뀌면 다시 맞춘다', () => {
    const observers: Array<() => void> = [];
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        observers.push(cb);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    try {
      render(h(Controlled, { initial: '불러온 초안' }));
      const area = screen.getByLabelText('글') as HTMLTextAreaElement;
      Object.defineProperty(area, 'scrollHeight', { configurable: true, get: () => 120 });
      Object.defineProperty(area, 'clientWidth', { configurable: true, get: () => 300 });
      observers.forEach((cb) => cb());
      expect(area.style.height).toBe('120px');
    } finally {
      globalThis.ResizeObserver = RO;
    }
  });

  it('높이를 다시 잴 때 스크롤되던 시트 본문이 위로 당겨지지 않는다', () => {
    function InSheet() {
      const [v, setV] = useState('');
      return h(
        'div',
        { 'data-testid': 'sheet' },
        h(Textarea, {
          'aria-label': '글',
          autoGrow: true,
          value: v,
          onChange: (e) => setV(e.target.value),
        })
      );
    }
    render(h(InSheet));
    const sheet = screen.getByTestId('sheet');
    const area = screen.getByLabelText('글') as HTMLTextAreaElement;
    let top = 54;
    Object.defineProperty(sheet, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (n: number) => {
        top = n;
      },
    });
    // 높이가 auto인 채로 배치를 다시 계산하면(scrollHeight를 읽는 순간) 내용이 짧아져
    // 브라우저가 시트 스크롤을 0으로 당기고 되돌리지 않는 것을 흉내 낸다
    Object.defineProperty(area, 'scrollHeight', {
      configurable: true,
      get: () => {
        if (area.style.height === 'auto') top = 0;
        return 240;
      },
    });
    fireEvent.change(area, { target: { value: '긴 글\n여러 줄' } });
    expect(area.style.height).toBe('240px');
    expect(sheet.scrollTop).toBe(54);
  });

  it('autoGrow가 없으면 지금처럼 둔다', () => {
    render(h(Textarea, { 'aria-label': '글' }));
    expect((screen.getByLabelText('글') as HTMLElement).className).not.toContain('resize-none');
  });
});
