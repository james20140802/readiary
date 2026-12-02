'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import clsx from 'clsx';
import s from './diary.module.css';

/** 한 번에 들어온 줄들이 차례로 나타나는 간격 */
const STAGGER_MS = 50;

/**
 * 연표의 줄을 화면에 들어올 때 한 번씩 드러낸다(data-in). 모양은 diary.module.css가 맡는다.
 * 같은 순간에 들어온 줄은 위에서부터 50ms씩 늦춘다. 한 번 드러난 줄은 다시 숨기지 않는다.
 */
export default function TimelineReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const rows = Array.from(ref.current?.children ?? []) as HTMLElement[];
    if (typeof IntersectionObserver === 'undefined') {
      rows.forEach((row) => row.setAttribute('data-in', ''));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
          .forEach((e, i) => {
            const row = e.target as HTMLElement;
            row.style.setProperty('--d', `${i * STAGGER_MS}ms`);
            row.setAttribute('data-in', '');
            io.unobserve(row);
          });
      },
      { rootMargin: '0px 0px -10% 0px' }
    );
    rows.forEach((row) => io.observe(row));
    return () => io.disconnect();
  }, []);

  return (
    <ol ref={ref} className={clsx(s.reveal, className)}>
      {children}
    </ol>
  );
}
