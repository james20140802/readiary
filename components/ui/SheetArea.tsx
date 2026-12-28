'use client';

import { useEffect, useRef } from 'react';

/** 이보다 적게 가리면 키보드가 아니라 주소창·외장 키보드 막대로 본다 */
const KEYBOARD_MIN = 100;
/** 키보드가 올라온 동안 시트 위로 남기는 틈 */
const TOP_GAP = 12;
/** 키보드가 내려가는 움직임이 끝날 때까지 */
const SETTLE_MS = 350;

const TEXT_FIELD =
  'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="file"], [type="range"])';

/** 시트가 줄어든 뒤 쓰던 자리가 아래로 잘리지 않게 한다. 글 중간을 고치던 중이면 위치를 건드리지 않는다 */
function reveal(field: HTMLElement, area: HTMLElement) {
  const atEnd = field instanceof HTMLTextAreaElement && field.selectionEnd === field.value.length;
  if (atEnd) field.scrollTop = field.scrollHeight;
  let box = field.parentElement;
  while (box && box !== area && !/auto|scroll/.test(getComputedStyle(box).overflowY)) {
    box = box.parentElement;
  }
  if (!box || box === area) return;
  const f = field.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  if (f.bottom > b.bottom && (atEnd || f.height <= b.height)) box.scrollTop += f.bottom - b.bottom;
}

/**
 * 시트가 놓이는 자리. 평소에는 화면 전체이고, 화면 키보드가 올라오면 키보드 위에 보이는 만큼만 쓴다.
 * iOS는 키보드가 떠도 fixed와 dvh의 기준을 줄이지 않아 시트 아래쪽이 키보드 뒤로 들어가므로 visualViewport로 직접 잰다.
 * 안쪽은 --sheet-max(시트 최대 높이)와 --sheet-vh(보이는 높이의 1/100)를 쓴다. 키보드가 없으면 둘 다 비어 있어 기본값(dvh)이 산다.
 */
export default function SheetArea({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const area = ref.current;
    const vv = window.visualViewport;
    if (!area || !vv) return;
    const pageY = window.scrollY;
    let height = 0; // 키보드가 올라온 동안의 보이는 높이. 0이면 내려가 있다
    let settle: ReturnType<typeof setTimeout> | undefined;

    // iOS가 커서를 보이려고 민 화면은, 시트가 배경 스크롤을 잠근 동안 사람이 되돌릴 수 없다
    const restorePage = () => {
      if (vv.scale > 1.01) return;
      if (window.scrollY !== pageY || vv.offsetTop > 0) window.scrollTo(0, pageY);
    };
    const clear = () => {
      area.style.paddingTop = '';
      area.style.paddingBottom = '';
      area.style.removeProperty('--sheet-max');
      area.style.removeProperty('--sheet-vh');
    };
    const update = () => {
      if (vv.scale > 1.01) return; // 손가락 확대로 좁아진 것이다
      const box = area.getBoundingClientRect();
      const covered = box.bottom - (vv.offsetTop + vv.height);
      // 밀린 만큼(offsetTop)은 빼지 않고 높이 차이로 판정한다 — 화면이 키보드 높이만큼 밀리면 아래쪽은 가려지지 않는다
      const keyboard = box.height - vv.height > KEYBOARD_MIN;
      if (!keyboard) {
        if (height === 0) return;
        height = 0;
        clear();
        restorePage();
        clearTimeout(settle);
        settle = setTimeout(restorePage, SETTLE_MS);
        return;
      }
      const field = document.activeElement;
      const typing =
        field instanceof HTMLElement && area.contains(field) && field.matches(TEXT_FIELD);
      // 시작할 때만 입력 중인지 본다 — 단추를 누르며 초점이 빠지는 순간 시트가 움직이면 누름이 빗나간다
      if (height === 0 && !typing) return;
      clearTimeout(settle);
      area.style.paddingTop = `${Math.max(0, vv.offsetTop - box.top)}px`;
      area.style.paddingBottom = `${Math.max(0, covered)}px`;
      if (height === vv.height) return;
      height = vv.height;
      area.style.setProperty('--sheet-max', `${height - TOP_GAP}px`);
      area.style.setProperty('--sheet-vh', `${height / 100}px`);
      if (typing) reveal(field, area);
    };

    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    // 키보드가 이미 떠 있는 채로 시트 안의 칸에 초점이 올 수 있다
    area.addEventListener('focusin', update);
    update();
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      area.removeEventListener('focusin', update);
      clearTimeout(settle);
    };
  }, []);

  // Headless UI의 iOS 스크롤 잠금은 손가락 스크롤을 허용할 대화상자를 처음 잠글 때 한 번만 정한다. 앞 시트(책 메뉴 등)가
  // 닫히는 사이에 열린 시트는 거기 들지 못해 안쪽 터치가 모두 막히므로, 시트 안의 터치는 같은 규칙으로 여기서 판단한다.
  // React는 포털 상자에서, Headless UI는 document에서 듣는다 — 그 사이인 body에서 끊어 시트 안의 터치 처리는 그대로 둔다
  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    const inside = (e: TouchEvent) => e.target instanceof Element && area.contains(e.target);
    const onStart = (e: TouchEvent) => {
      if (inside(e)) e.stopPropagation();
    };
    const onMove = (e: TouchEvent) => {
      if (!inside(e)) return;
      e.stopPropagation();
      if (e.target instanceof HTMLInputElement) return;
      let el: Element | null = e.target as Element;
      while (el && el !== area) {
        if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) return;
        el = el.parentElement;
      }
      // 넘길 것이 없는 자리를 끌면 뒤 화면이 끌려간다
      if (e.cancelable) e.preventDefault();
    };
    const body = area.ownerDocument.body;
    body.addEventListener('touchstart', onStart, { passive: true });
    body.addEventListener('touchmove', onMove, { passive: false });
    return () => {
      body.removeEventListener('touchstart', onStart);
      body.removeEventListener('touchmove', onMove);
    };
  }, []);

  return (
    <div ref={ref} className="fixed inset-0 flex items-end justify-center lg:items-center">
      {children}
    </div>
  );
}
