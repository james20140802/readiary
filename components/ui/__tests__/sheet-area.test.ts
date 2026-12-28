// @vitest-environment jsdom
import { createElement as h } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SheetArea from '../SheetArea';

/** 화면 키보드 흉내 — iOS처럼 fixed 상자(800)는 그대로 두고 보이는 영역만 바꾼다 */
class FakeViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;
  set(next: Partial<Pick<FakeViewport, 'height' | 'offsetTop' | 'scale'>>) {
    Object.assign(this, next);
    this.dispatchEvent(new Event('resize'));
  }
}
let vv: FakeViewport;
let scrollTo: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vv = new FakeViewport();
  vi.stubGlobal('visualViewport', vv);
  scrollTo = vi.fn((_x: number, y: number) => {
    window.scrollY = y;
    vv.offsetTop = 0;
  });
  vi.stubGlobal('scrollTo', scrollTo);
  window.scrollY = 120;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    top: 0,
    bottom: 800,
    height: 800,
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const show = () => {
  render(
    h(
      SheetArea,
      null,
      h('textarea', { 'aria-label': '글' }),
      h('button', { type: 'button' }, '저장')
    )
  );
  return screen.getByLabelText('글').parentElement as HTMLElement;
};
const typeIn = () => act(() => screen.getByLabelText('글').focus());

describe('SheetArea', () => {
  it('키보드가 올라오면 밀린 위치까지 따라가 보이는 만큼만 쓴다', () => {
    const area = show();
    typeIn();
    vv.set({ height: 450, offsetTop: 200 });
    expect(area.style.paddingTop).toBe('200px');
    expect(area.style.paddingBottom).toBe('150px');
    expect(area.style.getPropertyValue('--sheet-max')).toBe('438px');
    expect(area.style.getPropertyValue('--sheet-vh')).toBe('4.5px');
  });

  it('화면이 키보드 높이만큼 다 밀려도 키보드로 알아본다', () => {
    const area = show();
    typeIn();
    vv.set({ height: 450, offsetTop: 350 });
    expect(area.style.paddingTop).toBe('350px');
    expect(area.style.paddingBottom).toBe('0px');
  });

  it('키보드가 내려가면 시트와 밀린 화면이 제자리로 돌아온다', () => {
    vi.useFakeTimers();
    const area = show();
    typeIn();
    vv.set({ height: 450, offsetTop: 200 });
    window.scrollY = 300;
    vv.set({ height: 800, offsetTop: 24 });
    expect(area.getAttribute('style') ?? '').toBe('');
    expect(scrollTo).toHaveBeenLastCalledWith(0, 120);
    // 내려가는 움직임이 끝난 뒤 다시 밀려 있어도 되돌린다
    vv.offsetTop = 24;
    scrollTo.mockClear();
    vi.advanceTimersByTime(400);
    expect(scrollTo).toHaveBeenCalledWith(0, 120);
  });

  it('초점만 빠지고 키보드가 아직 있으면 움직이지 않는다 — 단추 누름이 빗나가지 않게', () => {
    const area = show();
    typeIn();
    vv.set({ height: 450 });
    act(() => screen.getByText('저장').focus());
    vv.set({ height: 450 });
    expect(area.style.paddingBottom).toBe('350px');
  });

  it.each([
    ['입력 중이 아닐 때', false, { height: 450 }],
    ['주소창만큼만 줄었을 때', true, { height: 720 }],
    ['손가락으로 확대했을 때', true, { height: 400, scale: 2 }],
  ])('%s는 그대로 둔다', (_name, typing, next) => {
    const area = show();
    if (typing) typeIn();
    vv.set(next);
    expect(area.getAttribute('style') ?? '').toBe('');
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
