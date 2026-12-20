import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/site';
import CopyrightReportForm from '@/components/legal/CopyrightReportForm';
import LegalDocument from '@/components/legal/LegalDocument';
import { COPYRIGHT_NOTICE_POSTED, copyrightNotice } from '@/lib/legal/copyright';
import { REPORT_FORM_OPENS_LABEL, reportFormOpen } from '@/lib/legal/copyrightReport';

// 신고 폼이 열리는 날을 지나면 바뀌어야 하므로 정적으로 굳히지 않는다
export const revalidate = 3600;

export const metadata: Metadata = pageMetadata({
  title: '저작권 침해 신고 안내 | Readiary',
  description: 'Readiary에서 저작권 침해를 신고하는 방법과 처리 절차입니다.',
  path: '/copyright',
});

/**
 * 저작권 침해 신고 안내 — 로그인 없이 누구나 본다. 권리자는 대개 회원이 아니므로
 * 랜딩 바닥글과 공유 화면에서 바로 오도록 링크를 둔다(저작권법 제103조 제4항의 "쉽게 알 수 있도록").
 */
export default function CopyrightPage() {
  return (
    <LegalDocument
      seal="Copyright"
      title="저작권 침해 신고 안내"
      effective={`${COPYRIGHT_NOTICE_POSTED}부터 게시`}
      body={copyrightNotice()}
      sibling={{ href: '/terms', label: '서비스 이용 약관' }}
    >
      <section aria-labelledby="copyright-report" className="mt-12 border-t border-hairline pt-8">
        <h2 id="copyright-report" className="mb-2 font-sans text-section-title text-ink">
          여기서 바로 신고하기
        </h2>
        {reportFormOpen() ? (
          <>
            <p className="mb-6 font-sans text-body text-ink-sub">
              아래 폼으로 보내면 운영자에게 바로 전달돼요. 전자우편이나 우편으로 보내셔도 같은
              절차로 처리해요.
            </p>
            <CopyrightReportForm />
          </>
        ) : (
          <p className="font-sans text-body text-ink-sub">
            신고 폼은 {REPORT_FORM_OPENS_LABEL}에 열려요. 그 전에는 위에 적은 전자우편으로 보내
            주세요. 같은 절차로 처리해요.
          </p>
        )}
      </section>
    </LegalDocument>
  );
}
