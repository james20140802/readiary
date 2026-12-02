import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center px-6 pb-20 pt-[calc(80px+var(--app-safe-top))] text-center">
      <div className="w-full">
        <h1 className="text-page-title font-semibold">이 해의 일기장을 찾을 수 없어요</h1>
      </div>
      <div className="w-full flex justify-end">
        <Link
          href="/profile"
          className="inline-flex min-h-11 items-center font-sans text-button text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          프로필로 돌아가기
        </Link>
      </div>
    </div>
  );
}
