'use client';

import Link from 'next/link';
import type { ComponentProps, MouseEvent } from 'react';
import { track } from '@/lib/analytics/client';
import type { BrowserEvent } from '@/lib/analytics/events';

type Props = ComponentProps<typeof Link> & { event: BrowserEvent };

/** `next/link` 그대로, 눌렀을 때 이용 분석 이벤트를 한 번 센다. 이동은 막지도 늦추지도 않는다. */
export default function TrackLink({ event, onClick, ...props }: Props) {
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    track(event);
  };
  return <Link {...props} onClick={handleClick} />;
}
