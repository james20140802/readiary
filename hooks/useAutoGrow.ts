'use client';

import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** 글 칸의 높이를 쓴 만큼으로 맞춘다. rows가 최소 높이다 */
export function fitToContent(el: HTMLTextAreaElement) {
  // 재려고 높이를 푸는 순간 문서(시트)가 짧아지면 브라우저가 스크롤을 위로 당긴다 — 재는 동안 감싼 칸의 높이를 붙들어 둔다
  const holder = el.parentElement;
  const held = holder?.style.minHeight ?? '';
  if (holder) holder.style.minHeight = `${holder.offsetHeight}px`;
  el.style.height = 'auto';
  // 아직 배치되지 않았으면(시트가 막 열리는 순간 등) 잴 수 없다 — 0으로 고정하지 말고 rows 높이로 두었다가 배치되면 다시 잰다
  // scrollHeight엔 테두리가 빠져 있다 — box 모양에서 마지막 줄이 잘리지 않게 더한다
  el.style.height =
    el.scrollHeight === 0 ? '' : `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  if (holder) holder.style.minHeight = held;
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
