'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

/** 문장을 고르는 한 줄 — 달의 발췌집 엮기와 이미지 내보내기가 같이 쓴다 */
export default function QuotePickRow({
  quote,
  meta,
  checked,
  disabled = false,
  onToggle,
}: {
  quote: string;
  meta: string;
  checked: boolean;
  /** 더 고를 수 없는 줄. 까닭은 meta에 적는다 */
  disabled?: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  const quoteId = `${id}-q`;
  const metaId = `${id}-m`;
  const quoteRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(false);

  // 세 줄을 넘는 문장에만 '전체 보기'를 둔다
  useLayoutEffect(() => {
    const el = quoteRef.current;
    if (!el || open) return;
    const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [quote, open]);

  return (
    <li className="border-t border-hairline py-3">
      <label
        className={`grid grid-cols-[28px_minmax(0,1fr)] gap-x-2.5 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
          aria-labelledby={quoteId}
          aria-describedby={metaId}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={`mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full border text-ink-invert transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper ${checked ? 'border-accent bg-accent' : 'border-hairline-strong bg-paper'}`}
        >
          {checked && <Check size={14} strokeWidth={2.5} />}
        </span>
        <span className="min-w-0">
          <span
            id={quoteId}
            ref={quoteRef}
            className={`whitespace-pre-wrap break-keep font-serif text-[16px] font-medium leading-[1.55] [overflow-wrap:anywhere] ${disabled ? 'text-ink-faint' : 'text-ink'} ${open ? 'block' : 'line-clamp-3'}`}
          >
            {quote}
          </span>
          <span id={metaId} className="mt-1 block font-sans text-fine text-ink-faint">
            {meta}
          </span>
        </span>
      </label>
      {/* 체크 라벨 안에 버튼을 넣을 수 없어 라벨 바로 아래, 문장 칸에 맞춰 둔다 */}
      {(clamped || open) && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="ml-[38px] min-h-10 font-sans text-fine font-semibold text-accent"
        >
          {open ? '접기' : '전체 보기'}
        </button>
      )}
    </li>
  );
}
