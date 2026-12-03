import { notFound } from 'next/navigation';

import { todayKST } from '@/lib/dates';
import { parseDiaryYear } from '@/lib/yearly-diary/model';
import { fetchDiaryYear, fetchDiaryYears } from '@/lib/yearly-diary/server';
import YearDiary from '@/components/yearly-diary/YearDiary';

interface Props {
  params: Promise<{ year: string }>;
}

export default async function YearDiaryPage({ params }: Props) {
  const year = parseDiaryYear((await params).year);
  if (year === null) notFound();

  const [diary, years] = await Promise.all([
    fetchDiaryYear(year),
    fetchDiaryYears().catch(() => [] as number[]),
  ]);

  return <YearDiary diary={diary} years={years} today={todayKST()} />;
}
