import { formatInTimeZone } from 'date-fns-tz';

/**
 * 내 기록을 마크다운으로 — AI에 붙여 넣어 함께 이야기하거나 다른 곳에 옮길 텍스트.
 * 기록만 담는다(안내문·장식 없음). 규칙은 docs/superpowers/specs/2026-10-30-record-export-design.md.
 * 책 한 권·한 달·모든 기록이 같은 기록 서식을 쓴다. 나중에 월별 일기장도 이 함수를 그대로 쓴다.
 */

export interface ExportReflection {
  body: string;
  /** ISO timestamptz — 덧붙인 날짜는 KST로 읽는다 */
  createdAt: string;
}

export interface ExportEntry {
  id: string;
  /** 'YYYY-MM-DD' 기록 날짜 */
  date: string;
  createdAt: string;
  quote: string | null;
  note: string | null;
  fromPage: number | null;
  toPage: number | null;
  reflections: ExportReflection[];
}

/** 책을 덮으며 남긴 글(덮으며). 책마다 하나 — 나만 보기 글도 내 꺼내기에는 담는다 */
export interface ExportClosing {
  body: string;
  /** ISO timestamptz — 남긴 날짜는 KST로 읽는다 */
  createdAt: string;
}

export interface ExportBook {
  userBookId: string;
  title: string;
  author: string | null;
  isFinished: boolean;
  entries: ExportEntry[];
  closing?: ExportClosing | null;
}

const KST = 'Asia/Seoul';

const hasText = (value: string | null): value is string => !!value && value.trim() !== '';

function parts(date: string) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return { y, m, d };
}

const fullDate = (date: string) => {
  const { y, m, d } = parts(date);
  return `${y}년 ${m}월 ${d}일`;
};
const monthDayLabel = (date: string) => {
  const { m, d } = parts(date);
  return `${m}월 ${d}일`;
};

function pageLabel(from: number | null, to: number | null): string | null {
  if (from != null && to != null && to > from) return `${from}~${to}쪽`;
  if (from != null) return `${from}쪽`;
  if (to != null) return `${to}쪽`;
  return null;
}

/** 날짜 → 작성 시각 → id 오름차순, 내용 없는 기록은 뺀다 */
export function exportableEntries(entries: ExportEntry[]): ExportEntry[] {
  return entries
    .filter((e) => hasText(e.quote) || hasText(e.note))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id)
    );
}

/** 제목 줄 뒤에 붙는 기록 본문(문장 → 생각 → 덧붙임)을 블록 목록으로 */
function entryBlocks(entry: ExportEntry): string[] {
  const blocks: string[] = [];
  if (hasText(entry.quote)) {
    blocks.push(
      entry.quote
        .split('\n')
        .map((line) => (line === '' ? '>' : `> ${line}`))
        .join('\n')
    );
  }
  if (hasText(entry.note)) blocks.push(entry.note);
  const reflections = entry.reflections
    .filter((r) => hasText(r.body))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (reflections.length > 0) {
    blocks.push(
      reflections
        .map((r) => {
          const date = fullDate(kstDate(r.createdAt));
          return `- ${date} 덧붙임: ${r.body.split('\n').join('\n  ')}`;
        })
        .join('\n')
    );
  }
  return blocks;
}

const kstDate = (iso: string) => formatInTimeZone(iso, KST, 'yyyy-MM-dd');

/** 내용 있는 덮으며만 */
const closingOf = (book: ExportBook): ExportClosing | null =>
  book.closing && hasText(book.closing.body) ? book.closing : null;

/** 책을 덮으며 남긴 글 — 기록 뒤, 책의 마지막 자리에 둔다 */
function closingBlocks(closing: ExportClosing, level: string, dateLabel: (date: string) => string) {
  return [`${level} 책을 덮으며 · ${dateLabel(kstDate(closing.createdAt))}`, closing.body];
}

function heading(level: string, dateLabel: string, entry: ExportEntry): string {
  const page = pageLabel(entry.fromPage, entry.toPage);
  return `${level} ${dateLabel}${page ? ` · ${page}` : ''}`;
}

function period(entries: ExportEntry[]): string | null {
  if (entries.length === 0) return null;
  const first = entries[0].date;
  const last = entries[entries.length - 1].date;
  if (first.slice(0, 10) === last.slice(0, 10)) return fullDate(first);
  const to = parts(first).y === parts(last).y ? monthDayLabel(last) : fullDate(last);
  return `${fullDate(first)} ~ ${to}`;
}

const join = (blocks: string[]) => `${blocks.join('\n\n')}\n`;

/** 책 한 권의 블록 — level은 책 제목의 '#' 수, 기록 제목은 한 단계 아래 */
function bookBlocks(book: ExportBook, entries: ExportEntry[], level: string): string[] {
  const meta = [book.author?.trim() || null, period(entries), book.isFinished ? '완독' : null]
    .filter(Boolean)
    .join(' · ');
  const closing = closingOf(book);
  const blocks = [`${level} ${book.title}`];
  if (meta && (entries.length > 0 || closing)) blocks.push(meta);
  for (const entry of entries) {
    blocks.push(heading(`${level}#`, fullDate(entry.date), entry), ...entryBlocks(entry));
  }
  if (closing) blocks.push(...closingBlocks(closing, `${level}#`, fullDate));
  return blocks;
}

export function bookMarkdown(book: ExportBook): string {
  return join(bookBlocks(book, exportableEntries(book.entries), '#'));
}

/** 책의 첫 자리 — 첫 기록, 기록이 없으면 덮으며 */
function firstMoment(entries: ExportEntry[], closing: ExportClosing | null) {
  if (entries.length > 0) return { date: entries[0].date, createdAt: entries[0].createdAt };
  return { date: kstDate(closing!.createdAt), createdAt: closing!.createdAt };
}

/** 내용 있는 기록이나 덮으며가 있는 책만, 첫 자리가 이른 책부터(한 달 내보내기와 같은 순서) */
function bookGroups(books: ExportBook[]) {
  return books
    .map((book) => ({ book, entries: exportableEntries(book.entries), closing: closingOf(book) }))
    .filter((g) => g.entries.length > 0 || g.closing)
    .sort((a, b) => {
      const x = firstMoment(a.entries, a.closing);
      const y = firstMoment(b.entries, b.closing);
      return x.date.localeCompare(y.date) || x.createdAt.localeCompare(y.createdAt);
    });
}

/** 지금까지의 모든 기록 — 책마다 책 한 권 내보내기와 같은 서식을 한 단계 낮춰 잇는다 */
export function allMarkdown(books: ExportBook[]): string {
  const blocks = ['# 모든 기록'];
  for (const { book, entries } of bookGroups(books))
    blocks.push(...bookBlocks(book, entries, '##'));
  return join(blocks);
}

export function monthMarkdown(month: string, books: ExportBook[]): string {
  const [y, m] = month.split('-').map(Number);
  const blocks = [`# ${y}년 ${m}월의 기록`];
  for (const { book, entries, closing } of bookGroups(books)) {
    const author = book.author?.trim();
    blocks.push(`## ${book.title}${author ? ` — ${author}` : ''}`);
    for (const entry of entries) {
      blocks.push(heading('###', monthDayLabel(entry.date), entry), ...entryBlocks(entry));
    }
    if (closing) blocks.push(...closingBlocks(closing, '###', monthDayLabel));
  }
  return join(blocks);
}

/** 'readiary-<이름>.md' — 파일 이름에 쓸 수 없는 문자는 '-'로, 앞뒤 공백·점·'-'는 지운다 */
export function exportFileName(base: string): string {
  const safe = base

    .replace(/[/\\:*?"<>|\u0000-\u001f\u007f]+/g, '-')
    .replace(/^[\s.-]+|[\s.-]+$/g, '')
    .slice(0, 80);
  return `readiary-${safe || '기록'}.md`;
}
