import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ShareEntryView from '@/components/tools/ShareEntryView';
import { fetchPublicEntry } from '@/lib/share/fetchPublicEntry';
import { NO_INDEX, SITE_NAME } from '@/lib/site';

type Props = { params: Promise<{ entry_id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { entry_id } = await params;
  const entry = await fetchPublicEntry(entry_id);
  if (!entry) return { title: 'Readiary', robots: NO_INDEX };
  const title = `${entry.nickname}님의 문장 | Readiary`;
  const description = (entry.quote ?? entry.note ?? '').slice(0, 120);
  return {
    title,
    description,
    // 링크를 받은 사람만 읽는 화면 — 닉네임과 문장이 검색 결과에 뜨지 않게 한다(약관 제6조 4항의 범위)
    robots: NO_INDEX,
    openGraph: {
      type: 'article',
      siteName: SITE_NAME,
      locale: 'ko_KR',
      url: `/share/e/${entry.id}`,
      title,
      description,
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function ShareEntryPage({ params }: Props) {
  const { entry_id } = await params;
  const entry = await fetchPublicEntry(entry_id);
  if (!entry) notFound();

  return <ShareEntryView entry={entry} />;
}
