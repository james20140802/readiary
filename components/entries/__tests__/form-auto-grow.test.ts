// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EntryFormBody from '../EntryFormBody';

vi.mock('@/components/ui/ActionNavigation', () => ({ default: () => null }));
vi.mock('@/components/photo-quote/PhotoQuoteButton', () => ({
  default: ({ onText }: { onText: (text: string) => void }) =>
    React.createElement('button', { type: 'button', onClick: () => onText('옮긴 글') }, '사진'),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** jsdom은 배치를 하지 않는다 — 글의 줄 수로 높이를 흉내 낸다 */
const mockHeight = () =>
  vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
    this: HTMLTextAreaElement
  ) {
    return Math.max(this.rows, this.value.split('\n').length) * 30;
  });
const show = (initial?: { quote?: string; note?: string }) =>
  render(React.createElement(EntryFormBody, { submitLabel: '남기기', onSubmit: vi.fn(), initial }));
const height = (label: string) => screen.getByLabelText(label).style.height;
const lines = (n: number) => Array.from({ length: n }, () => '줄').join('\n');

describe('기록 폼의 글 칸 높이', () => {
  it.each([
    ['문장', '120px'],
    ['생각', '90px'],
  ])('%s 칸은 쓴 만큼 늘고, 지우면 처음 높이까지 줄어든다', (label, least) => {
    mockHeight();
    show();
    expect(height(label)).toBe(least);
    fireEvent.change(screen.getByLabelText(label), { target: { value: lines(10) } });
    expect(height(label)).toBe('300px');
    fireEvent.change(screen.getByLabelText(label), { target: { value: '' } });
    expect(height(label)).toBe(least);
  });

  it('고칠 기록을 열면 처음부터 글 전체가 보인다', () => {
    mockHeight();
    show({ quote: lines(8), note: lines(6) });
    expect(height('문장')).toBe('240px');
    expect(height('생각')).toBe('180px');
  });

  it('사진에서 옮긴 글이 들어와도 맞춘다', () => {
    mockHeight();
    show({ quote: lines(8) });
    fireEvent.click(screen.getByText('사진'));
    // 쓰던 글 뒤에 빈 줄 하나를 두고 붙는다
    expect(height('문장')).toBe('300px');
  });
});
