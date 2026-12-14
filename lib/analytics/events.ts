/**
 * 이용 분석 이벤트 허용 목록 — 설계 문서의 「이벤트 15개」 표와 처리방침 제1조 제6호가 기준이다.
 * 여기 없는 이벤트·속성은 보내지 않는다. 더하려면 처리방침과 docs/operations/product-analytics.md를 같이 고친다.
 */

/** 이메일 소식 링크의 종류 — 닫힌 목록. 모르는 값은 버린다 */
export type EmailKind = 'news';

export type AnalyticsEvent =
  | { name: 'landing_viewed' }
  | { name: 'start_clicked'; position: 'hero' | 'footer' }
  | { name: 'signup_started'; method: 'email' | 'google' }
  | { name: 'onboarding_completed'; method: 'email' | 'google' }
  | { name: 'book_registered'; source: 'search' | 'barcode' | 'manual'; nth_book: number }
  | {
      name: 'entry_saved';
      has_quote: boolean;
      has_note: boolean;
      has_page: boolean;
      from_photo: boolean;
      nth_entry: number;
    }
  | { name: 'book_finished'; has_total_pages: boolean }
  | {
      name: 'app_opened';
      display_mode: 'standalone' | 'browser';
      device_type: 'mobile' | 'tablet' | 'desktop';
    }
  | { name: 'recall_card_opened' }
  | { name: 'monthly_excerpt_opened'; owner: 'mine' | 'friend' }
  | { name: 'records_exported'; scope: 'all' | 'book' | 'month' }
  | { name: 'friend_added' }
  | { name: 'like_added'; target: 'entry' | 'excerpt' }
  | { name: 'comment_added'; target: 'entry' | 'excerpt' }
  | { name: 'notification_opened'; channel: 'push' | 'email'; kind?: EmailKind };

export type AnalyticsEventName = AnalyticsEvent['name'];

/** 서버가 DB 저장 성공 뒤에 보내는 이벤트 */
export type ServerEvent = Extract<
  AnalyticsEvent,
  {
    name:
      | 'onboarding_completed'
      | 'book_registered'
      | 'entry_saved'
      | 'records_exported'
      | 'friend_added'
      | 'like_added'
      | 'comment_added';
  }
>;

/** 브라우저가 보내는 이벤트 */
export type BrowserEvent = Exclude<AnalyticsEvent, ServerEvent>;
