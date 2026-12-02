/** 해마다 일기장의 완독한 책 한 줄. 놓이는 날은 finished_at의 KST 날짜, 없으면 마지막 기록 날짜의 해다. */
export interface DiaryFinishedRow {
  userBookId: string;
  bookId: string;
  title: string;
  author: string | null;
  /** 책 표지. 없으면 제목으로 그린 표지를 쓴다. */
  coverUrl?: string | null;
  /** 'YYYY-MM-DD'. finished_at이 빈 옛 완독 책은 null. */
  finishedOn: string | null;
  month: number;
  /** 이 책의 문장. 없으면 null. */
  sentence: string | null;
  /** 책 후기 앞 300자. 없으면 null. */
  closing: string | null;
  closingMore: boolean;
}

/** 해마다 일기장의 읽은 책 한 줄. 그 해에 기록을 남겼지만 완독 줄에 없는 책이다. */
export interface DiaryReadingRow {
  userBookId: string;
  bookId: string;
  title: string;
  coverUrl?: string | null;
  sentenceCount: number;
}

export interface DiaryYear {
  year: number;
  bookCount: number;
  sentenceCount: number;
  finished: DiaryFinishedRow[];
  reading: DiaryReadingRow[];
}

/** 프로필 일기장 장의 해 한 줄. covers는 그 해에 다 읽은 책의 표지로, 늦게 읽은 책부터 몇 권만 담는다. */
export interface DiaryShelfYear {
  year: number;
  bookCount: number;
  sentenceCount: number;
  covers: { title: string; coverUrl: string | null }[];
}
