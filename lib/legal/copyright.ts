/**
 * 저작권 침해 신고 안내 — /copyright 에 실린다.
 *
 * 저작권법 제103조 제4항은 온라인서비스제공자가 복제·전송의 중단과 재개 요구를 받을 사람(수령인)을 정해
 * 이용자가 쉽게 알 수 있게 공지하라고 하고, 시행령 제44조는 공지할 항목을 정한다
 * (성명과 소속, 전화번호·팩스번호·전자우편주소, 우편물을 받을 주소).
 * 절차의 기한(통보 3일, 재개 요구 30일, 재개 예정일 7~14일)은 시행령 제41조~제43조를 따른다.
 *
 * 전화번호는 운영자 개인 정보라 코드에 박지 않고 env로 받는다(연락 메일과 같은 방식). 비어 있으면 "준비 중"으로 표시한다.
 * 우편 주소는 운영자 집 주소를 상시 공개하지 않기로 해(2026-12-20 운영자 결정) 요청하면 알려 주는 문구로 둔다.
 * 제44조 문언(상시 표시)에는 못 미친다 — 주소를 마련하면 `address`에 넣는다.
 */

import { CURRENT_SUPPORT_EMAIL, supportEmailAt } from './contact';

/** 처음 게시한 날 — 공고 기간이 필요한 약관과 달리, 수령인 공지는 게시한 날부터 효력이 있다 */
export const COPYRIGHT_NOTICE_POSTED = '2026년 12월 20일';

export interface CopyrightAgent {
  name: string;
  department: string;
  email: string | null;
  phone: string | null;
  fax: string | null;
  /** 상시 공개할 우편 주소가 없으면 null — 요청 시 안내 문구가 대신 실린다 */
  address: string | null;
}

function env(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * 수령인 — 개인정보 보호책임자와 같은 운영자다(처리방침 제10조).
 * 전자우편은 다른 화면과 같은 문의 주소다 — 2027년 1월 12일 0시(KST)부터 Readiary 전용 주소(lib/legal/contact.ts).
 * 그 전이거나 전용 주소가 비어 있으면 지금 주소(`NEXT_PUBLIC_SUPPORT_EMAIL`)를 쓴다.
 */
export function copyrightAgent(
  source: NodeJS.ProcessEnv = process.env,
  now: number = Date.now()
): CopyrightAgent {
  return {
    name: '김상협',
    department: 'Readiary 운영자',
    email: supportEmailAt(now, env(source.NEXT_PUBLIC_SUPPORT_EMAIL) ?? CURRENT_SUPPORT_EMAIL),
    phone: env(source.NEXT_PUBLIC_COPYRIGHT_AGENT_PHONE),
    fax: env(source.NEXT_PUBLIC_COPYRIGHT_AGENT_FAX),
    address: null,
  };
}

const PENDING = '준비 중';

/** 운영 env로 채우는 항목(전자우편·전화)이 채워졌는지 — 운영 점검과 테스트가 쓴다 */
export function copyrightAgentComplete(agent: CopyrightAgent): boolean {
  return Boolean(agent.email && agent.phone);
}

const ADDRESS_ON_REQUEST =
  '우편으로 보내실 분은 전자우편이나 아래 신고 폼으로 요청하시면 받을 주소를 알려 드립니다';

export function copyrightNotice(agent: CopyrightAgent = copyrightAgent()): string {
  return `Readiary(이하 "서비스")는 회원이 옮겨 적은 책의 문장을 친구, 문장 토론, 공유 링크, 달의 발췌집으로 보여 줍니다. 이 과정에서 권리자의 저작권이 침해되었다고 보시면 아래 수령인에게 알려 주세요. 저작권법 제103조와 같은 법 시행령이 정한 절차로 처리합니다.

제1조 (신고를 받는 사람)
저작권법 제103조 제4항에 따라 복제·전송의 중단과 재개 요구를 받을 사람(수령인)을 다음과 같이 정합니다.
- 성명: ${agent.name}
- 소속: ${agent.department}
- 전자우편: ${agent.email ?? PENDING}
- 전화번호: ${agent.phone ?? PENDING}
- 팩스번호: ${agent.fax ?? '없음'}
- 우편 주소: ${agent.address ?? ADDRESS_ON_REQUEST}

제2조 (중단을 요청하는 방법)
1. 저작권 등 권리를 가진 분(권리주장자)은 이 페이지 아래의 신고 폼, 또는 위 수령인의 전자우편이나 우편으로 다음 내용을 보내 주세요.
   - 권리주장자의 성명(법인이면 이름과 대표자), 연락처
   - 침해되었다고 보는 저작물의 제목과 저작자
   - 서비스 안에서 그 내용이 보이는 위치(공유 링크 주소 등)와 중단을 요청하는 이유
   - 권리를 가졌음을 보여 주는 자료(저작권 등록증 사본, 저작자로 이름이 표시된 저작물 사본 등)
2. 저작권법 시행규칙이 정한 복제·전송 중단 요청서 서식을 써도 됩니다.
3. 정당한 권리 없이 중단이나 재개를 요구해 손해가 생기면 요구한 사람이 배상해야 합니다(저작권법 제103조 제6항).

제3조 (처리 절차)
1. 서비스는 요청을 받으면 지체 없이 해당 콘텐츠가 다른 사람에게 보이지 않게 합니다.
2. 중단한 날부터 3일 안에 권리주장자와 그 콘텐츠를 올린 회원에게 중단 사실을 알리고, 회원에게는 요청서 사본과 함께 다시 보이게 해 달라고 요구할 수 있다는 것을 알립니다.
3. 회원은 중단을 통보받은 날부터 30일 안에 정당한 권리가 있음을 보여 주는 자료(저작권 등록증 사본, 이용 허락을 받은 계약서 사본, 저작재산권 보호기간이 끝났음을 보여 주는 자료 등)를 보내 재개를 요구할 수 있습니다.
4. 서비스는 재개 요구를 받으면 3일 안에 확인하고, 정당하다고 보면 재개 요구를 받은 날부터 7일이 지난 뒤 14일 안에 다시 보이게 하며 그 날짜를 권리주장자에게 미리 알립니다. 권리주장자가 그 전에 침해 회원을 상대로 소송을 제기한 사실을 알려 오면 재개하지 않습니다.

제4조 (반복되는 침해)
같은 회원이 권리 침해로 여러 번 중단 요청을 받으면 이용 약관 제5조에 따라 이용을 제한할 수 있습니다.

제5조 (그 밖의 문의)
저작권 외의 권리 침해(명예훼손, 초상권 등)나 서비스 이용 문의도 위 전자우편으로 받습니다. 서비스 안에서는 문장 토론의 신고 기능을 쓸 수 있습니다.

이 안내는 ${COPYRIGHT_NOTICE_POSTED}부터 게시합니다.`;
}
