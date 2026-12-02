/** 친구에게 보이는 덮으며 — 나만 보기 글은 응답에 담기지 않는다 */
export interface BookClosingText {
  body: string;
  createdAt: string;
}

/** 내 덮으며. isPrivate는 나만 보기 여부 */
export interface OwnBookClosingText extends BookClosingText {
  isPrivate: boolean;
  updatedAt: string;
}

export interface OwnBookClosing {
  mode: 'own';
  closing: OwnBookClosingText | null;
}

export interface FriendBookClosing {
  mode: 'friend';
  closing: BookClosingText | null;
}

export type BookClosing = OwnBookClosing | FriendBookClosing;
