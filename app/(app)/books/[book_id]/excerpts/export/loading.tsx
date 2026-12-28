import ComposeSkeleton from '@/components/monthly-excerpt/ComposeSkeleton';

export default function Loading() {
  return (
    <ComposeSkeleton
      title="이미지로 내보내기"
      back={{ href: '/books', label: '발췌집' }}
      label="내보내기 화면을 펼치는 중"
      chips={false}
    />
  );
}
