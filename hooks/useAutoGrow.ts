'use client';

import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** 칸을 품은 스크롤 상자(시트 본문, 문서)들의 현재 위치. 높이를 잠깐 auto로 되돌리는 사이 브라우저가 당긴 위치를 되돌리는 데 쓴다 */
const scrolledAncestors = (el: HTMLElement) => {
  const kept: Array<[Element, number]> = [];
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.scrollTop > 0) kept.push([p, p.scrollTop]);
  }
  const doc = el.ownerDocument.scrollingElement;
  if (doc && doc.scrollTop > 0 && !kept.some(([n]) => n === doc)) kept.push([doc, doc.scrollTop]);
  return kept;
};

/** 글 칸의 높이를 쓴 만큼으로 맞춘다. rows가 최소 높이다 */
export function fitToContent(el: HTMLTextAreaElement) {
  // 높이를 auto로 되돌리는 순간 시트 내용이 짧아져 브라우저가 시트의 스크롤을 위로 당긴다 — 재기 전 위치를 기억해 둔다
  const kept = scrolledAncestors(el);
  el.style.height = 'auto';
  // 아직 배치되지 않았으면(시트가 막 열리는 순간 등) 잴 수 없다 — 0으로 고정하지 말고 rows 높이로 두었다가 배치되면 다시 잰다
  if (el.scrollHeight === 0) {
    el.style.height = '';
  } else {
    // scrollHeight엔 테두리가 빠져 있다 — box 모양에서 마지막 줄이 잘리지 않게 더한다
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }
  for (const [node, top] of kept) {
    if (node.scrollTop !== top) node.scrollTop = top;
  }
}

/** 값이 바뀔 때(불러온 글·사진에서 옮긴 글 포함)와 칸의 폭이 바뀔 때 높이를 다시 맞춘다 */
export function useAutoGrow(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: unknown,
  enabled = true
) {
  useLayoutEffect(() => {
    if (enabled && ref.current) fitToContent(ref.current);
  }, [enabled, ref, value]);
  // 배치되는 순간과 폭이 바뀔 때(줄바꿈이 달라진다) 다시 맞춘다. 높이만 바뀐 알림은 무시해 되먹임을 막는다
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof ResizeObserver === 'undefined') return;
    let width = -1;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fitToContent(el);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled, ref]);
}
