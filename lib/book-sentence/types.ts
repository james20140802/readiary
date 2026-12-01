export type BookSentenceSource = 'picked' | 'auto';

/** 내 책의 문장. friendFallback은 친구에게 무엇이 보이는지(다른 문장 | 없음). */
export interface OwnBookSentence {
  mode: 'own';
  entryId: string | null;
  source: BookSentenceSource | null;
  friendFallback: 'other' | 'none' | null;
}

/** 친구에게 보이는 문장. 비공개 기록의 단서(source 등)는 담기지 않는다. */
export interface FriendBookSentence {
  mode: 'friend';
  entryId: string | null;
}

export type BookSentence = OwnBookSentence | FriendBookSentence;
