'use client';

import { useState } from 'react';
import { ExternalLink, Copy, Check } from 'lucide-react';
import Button from '@/components/ui/Button';
import type { InAppBrowser } from '@/lib/auth/inAppBrowser';

interface InAppBrowserNoticeProps {
  browser: InAppBrowser;
  /** 바깥 브라우저에서 다시 열 주소(지금 화면 그대로) */
  url: string;
}

/**
 * 앱 안 브라우저에서 Google 버튼 자리에 놓는 안내. Google이 이런 브라우저의 로그인을 막으므로
 * 바깥 브라우저로 여는 길(가능하면 바로 열기, 아니면 메뉴 안내)과 주소 복사를 준다.
 * 이메일 로그인·가입은 여기서도 되므로 그 길은 그대로 둔다.
 */
export default function InAppBrowserNotice({ browser, url }: InAppBrowserNoticeProps) {
  const [copied, setCopied] = useState(false);
  // 안드로이드 intent만 Chrome을 콕 집어 연다. 카카오톡·라인은 기기의 기본 브라우저로 연다
  const opensChrome =
    browser.platform === 'android' && browser.app !== 'kakaotalk' && browser.app !== 'line';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // 웹뷰가 클립보드를 막으면 아래 주소를 길게 눌러 복사하도록 둔다
      setCopied(false);
    }
  };

  return (
    <div className="space-y-3 pt-2" role="note" aria-labelledby="inapp-browser-title">
      <div className="space-y-1">
        <p id="inapp-browser-title" className="text-body-sm font-semibold text-ink">
          {browser.appName} 안에서는 Google 로그인을 쓸 수 없어요
        </p>
        <p className="text-caption text-ink-sub">
          Safari나 Chrome 같은 브라우저에서 이 화면을 열면 Google로 계속할 수 있어요. 이메일로는
          여기서도 바로 할 수 있어요.
        </p>
      </div>

      {browser.openExternalHref ? (
        <Button asChild variant="secondary" fullWidth>
          <a href={browser.openExternalHref}>
            <ExternalLink aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
            {opensChrome ? 'Chrome에서 열기' : '브라우저에서 열기'}
          </a>
        </Button>
      ) : (
        <p className="text-caption text-ink-sub">
          {/* 바로 열기 링크가 없는 경우는 아이폰뿐이다(안드로이드는 Chrome intent가 있다) */}
          오른쪽 위 <span aria-label="더보기">⋯</span> 메뉴에서 ‘외부 브라우저에서 열기’나 ‘Safari로
          열기’를 고르거나, 주소를 복사해 Safari에 붙여 넣어 주세요.
        </p>
      )}

      <Button variant="secondary" fullWidth onClick={copy}>
        {copied ? (
          <Check aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
        ) : (
          <Copy aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
        )}
        {copied ? '주소를 복사했어요' : '주소 복사'}
      </Button>
      <p className="select-all break-all text-center text-caption text-ink-faint">{url}</p>
      <span className="sr-only" aria-live="polite">
        {copied ? '주소를 복사했어요' : ''}
      </span>
    </div>
  );
}
