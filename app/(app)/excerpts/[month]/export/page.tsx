import { notFound, redirect } from 'next/navigation';
import MonthlyExcerptExport from '@/components/monthly-excerpt/MonthlyExcerptExport';
import { isMonthKey } from '@/lib/monthly-excerpt/month';
import { fetchMyMonthlyExcerpt } from '@/lib/monthly-excerpt/server';

interface Props {
  params: Promise<{ month: string }>;
}

/** 내가 엮은 달을 이미지로 내보낸다. 아직 엮지 않았으면 엮기로 보낸다. */
export default async function MonthlyExcerptExportPage({ params }: Props) {
  const { month } = await params;
  if (!isMonthKey(month)) notFound();

  const excerpt = await fetchMyMonthlyExcerpt(month);
  if (!excerpt) redirect(`/excerpts/${month}/compose`);

  return <MonthlyExcerptExport month={month} items={excerpt.items} />;
}
