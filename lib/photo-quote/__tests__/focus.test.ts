// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { focusAtEnd } from '../focus';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const field = (value: string) => {
  const el = document.createElement('textarea');
  el.value = value;
  document.body.append(el);
  return el;
};

it('포커스를 두고 커서를 글 끝에 놓는다', () => {
  const el = field('새 문장');
  focusAtEnd(el);
  expect(document.activeElement).toBe(el);
  expect(el.selectionStart).toBe('새 문장'.length);
});

it('대화상자가 포커스를 가져가면 늦게 도는 타이머가 다시 건다', () => {
  const el = field('새 문장');
  const other = document.createElement('button');
  document.body.append(other);
  focusAtEnd(el);
  other.focus();
  vi.advanceTimersByTime(250);
  expect(document.activeElement).toBe(el);
});

it('칸이 떨어지고 전역 document가 사라진 뒤에 타이머가 돌아도 오류가 나지 않는다', () => {
  const el = field('새 문장');
  focusAtEnd(el);
  el.remove();
  vi.stubGlobal('document', undefined);
  expect(() => vi.runAllTimers()).not.toThrow();
});
