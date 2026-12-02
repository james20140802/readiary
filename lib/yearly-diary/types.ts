/** 해마다 일기장의 완독한 책 한 줄. 놓이는 날은 finished_at의 KST 날짜, 없으면 마지막 기록 날짜의 해다. */
export interface DiaryFinishedRow {
  userBookId: string;
  bookId: string;
  title: string;
  author: string | null;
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
  sentenceCount: number;
}

export interface DiaryYear {
  year: number;
  bookCount: number;
  sentenceCount: number;
  finished: DiaryFinishedRow[];
  reading: DiaryReadingRow[];
}
