'use client';

import { useEffect, useRef } from 'react';
import { track } from '@/lib/analytics/client';
import type { BrowserEvent } from '@/lib/analytics/events';

/** 화면이 열릴 때 이벤트를 한 번 센다. 리렌더와 StrictMode의 이중 실행에도 한 번만 보낸다. */
export default function TrackOnMount({ event }: { event: BrowserEvent }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track(event);
    // 마운트 때의 이벤트만 센다 — 속성이 나중에 바뀌어도 다시 보내지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
