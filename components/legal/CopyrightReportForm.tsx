'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Button from '@/components/ui/Button';
import FormAlert from '@/components/ui/FormAlert';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { REPORT_LIMITS, type ReportField } from '@/lib/legal/copyrightReport';

const MESSAGES: Partial<Record<ReportField, string>> = {
  name: '이름을 적어 주세요.',
  email: '답장을 받을 전자우편 주소를 적어 주세요.',
  phone: '전화번호를 다시 확인해 주세요.',
  workTitle: '저작물 제목을 적어 주세요.',
  location: '문제가 된 위치(공유 링크 주소 등)를 적어 주세요.',
  evidence: '권리를 가졌음을 보여 주는 내용을 적어 주세요.',
  details: '요청 내용이 너무 길어요.',
  confirm: '안내를 확인했다고 체크해 주세요.',
};

type Status = 'idle' | 'sending' | 'sent';

/**
 * 저작권 침해 신고 폼 — /copyright 안내 아래에 놓는다. 로그인 없이 쓰고, 보낸 내용은 운영자만 보는 DB에 보관한다.
 * `website` 칸은 사람에게 보이지 않는 빈칸이다(자동 제출 거르기).
 */
export default function CopyrightReportForm() {
  // 폼을 연 시점 — 보낼 때까지 걸린 시간으로 서버가 너무 빠른 제출(자동 제출)을 거른다.
  // 기기 시계와 상관없도록 시각이 아니라 이 페이지 안에서 잰 경과 시간만 보낸다.
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  const [status, setStatus] = useState<Status>('idle');
  const [errors, setErrors] = useState<ReportField[]>([]);
  const [alert, setAlert] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? '');
    setStatus('sending');
    setAlert(null);
    try {
      const response = await fetch('/api/copyright-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: value('name'),
          email: value('email'),
          phone: value('phone'),
          workTitle: value('workTitle'),
          workAuthor: value('workAuthor'),
          location: value('location'),
          evidence: value('evidence'),
          details: value('details'),
          confirm: form.get('confirm') === 'on',
          website: value('website'),
          elapsedMs: openedAt.current === null ? 0 : performance.now() - openedAt.current,
        }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok) {
        setStatus('sent');
        return;
      }
      setErrors(Array.isArray(result?.fields) ? result.fields : []);
      setAlert(typeof result?.error === 'string' ? result.error : '신고를 보내지 못했어요.');
    } catch {
      setAlert('신고를 보내지 못했어요. 연결을 확인하고 다시 보내 주세요.');
    }
    setStatus('idle');
  }

  if (status === 'sent') {
    return (
      <div role="status" className="rounded-[6px] border border-hairline px-5 py-4 font-sans">
        <p className="text-body font-bold text-ink">신고를 받았어요.</p>
        <p className="mt-1 text-caption text-ink-sub">
          확인한 뒤 적어 주신 전자우편으로 처리 결과를 알려 드릴게요.
        </p>
      </div>
    );
  }

  const error = (field: ReportField) => (errors.includes(field) ? MESSAGES[field] : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 font-sans">
      {alert && <FormAlert>{alert}</FormAlert>}
      <Input
        name="name"
        label="신고하는 분의 이름 (법인이면 이름과 대표자)"
        autoComplete="name"
        required
        maxLength={REPORT_LIMITS.name}
        error={error('name')}
      />
      <Input
        name="email"
        type="email"
        label="답장을 받을 전자우편"
        autoComplete="email"
        required
        maxLength={REPORT_LIMITS.email}
        error={error('email')}
      />
      <Input
        name="phone"
        type="tel"
        label="전화번호 (선택)"
        autoComplete="tel"
        maxLength={REPORT_LIMITS.phone}
        error={error('phone')}
      />
      <Input
        name="workTitle"
        label="저작물 제목"
        required
        maxLength={REPORT_LIMITS.workTitle}
        error={error('workTitle')}
      />
      <Input
        name="workAuthor"
        label="저작자 (선택)"
        maxLength={REPORT_LIMITS.workAuthor}
        error={error('workAuthor')}
      />
      <Textarea
        name="location"
        aria-label="문제가 된 위치"
        label="문제가 된 위치 — 공유 링크 주소나 화면 설명"
        required
        rows={2}
        fullWidth
        maxLength={REPORT_LIMITS.location}
        error={error('location')}
      />
      <Textarea
        name="evidence"
        aria-label="권리를 가졌음을 보여 주는 내용"
        label="권리를 가졌음을 보여 주는 내용 — 저작권 등록 번호, 저작자로 이름이 실린 책 정보 등"
        required
        rows={4}
        fullWidth
        maxLength={REPORT_LIMITS.evidence}
        error={error('evidence')}
      />
      <Textarea
        name="details"
        aria-label="요청 내용"
        label="요청 내용 (선택)"
        rows={3}
        fullWidth
        maxLength={REPORT_LIMITS.details}
        error={error('details')}
      />
      {/* 사람에게는 보이지 않는 칸 — 채워져 오면 자동 제출로 본다 */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          웹사이트
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p className="text-caption text-ink-sub">
        신고를 처리하려고 이름, 전자우편, 전화번호(적은 경우)와 신고 내용을 받아 운영자만 볼 수 있는
        Readiary 데이터베이스에 보관하고, 처리가 끝난 날부터 1년 뒤 지웁니다(저작권법 제103조의
        절차를 지키기 위한 처리). 적은 내용은 기록을 올린 회원에게 중단 사실을 알릴 때 요청서
        사본으로 함께 전달됩니다.
      </p>
      <label className="flex min-h-11 items-start gap-2 text-caption text-ink">
        <input
          type="checkbox"
          name="confirm"
          className="mt-1 h-4 w-4 accent-accent"
          aria-invalid={errors.includes('confirm') ? true : undefined}
        />
        <span>
          위 안내를 읽었고, 정당한 권리 없이 중단을 요청해 생긴 손해는 요청한 사람이 배상해야 한다는
          것을 알고 있어요.
        </span>
      </label>
      {error('confirm') && <p className="text-caption text-danger">{error('confirm')}</p>}
      <Button type="submit" loading={status === 'sending'} disabled={status === 'sending'}>
        신고 보내기
      </Button>
    </form>
  );
}
