'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import ActionNavigation from '@/components/ui/ActionNavigation';
import Button from '@/components/ui/Button';
import FormGroup from '@/components/ui/FormGroup';
import FormLabel from '@/components/ui/FormLabel';
import FormAlert from '@/components/ui/FormAlert';
import { Input } from '@/components/ui/Input';
import PasswordInput from '@/components/auth/PasswordInput';
import { useActionLock } from '@/hooks/useActionLock';
import { resetAnalytics } from '@/lib/analytics/client';
import { createSupabaseClient } from '@/lib/supabase/client';
import { disableAccountPush, disableDevicePush } from '@/lib/push/browser';
import { clearPwaCaches } from '@/lib/pwa/clear-caches';
import { hasPasswordIdentity } from '@/lib/account/deletion';
import { describeAuthError, validateNewPassword } from '@/lib/auth/authErrors';
import {
  isReauthenticationCodeInvalid,
  needsReauthentication,
  normalizeReauthCode,
} from '@/lib/auth/reauth';

export type PasswordAccount =
  | { state: 'loading' }
  | { state: 'password'; email: string }
  /** 소셜 로그인으로만 만든 계정 — 확인할 현재 비밀번호가 없다 */
  | { state: 'no-password' };

/** 'form' 은 현재·새 비밀번호, 'code' 는 Supabase 가 요구한 이메일 확인 코드(nonce) 입력 */
export type PasswordStep = 'form' | 'code';

export interface PasswordFormViewProps {
  account: PasswordAccount;
  step: PasswordStep;
  currentPassword: string;
  password: string;
  confirmPassword: string;
  code: string;
  currentError: string | null;
  newError: string | null;
  codeError: string | null;
  formError: string | null;
  loading: boolean;
  resending: boolean;
  onCurrentPassword: (v: string) => void;
  onPassword: (v: string) => void;
  onConfirmPassword: (v: string) => void;
  onCode: (v: string) => void;
  onSubmitForm: (e: React.FormEvent) => void;
  onSubmitCode: (e: React.FormEvent) => void;
  onResend: () => void;
  onBackToForm: () => void;
  onClose: () => void;
}

const LEAD = 'break-keep font-serif text-[17px] leading-[1.65] text-ink';

/** 비밀번호 바꾸기 시트의 몸 — 현재·새 비밀번호, 필요하면 메일로 받은 여섯 자리 확인 */
export function PasswordFormView(props: PasswordFormViewProps) {
  const { account, step, loading, formError } = props;

  if (account.state === 'loading') {
    return (
      <p role="status" className="font-sans text-body-sm text-ink-sub">
        계정을 확인하는 중…
      </p>
    );
  }

  if (account.state === 'no-password') {
    return (
      <div className="space-y-4">
        <p className={LEAD}>
          이 계정은 Google 등 소셜 로그인으로 만들어 비밀번호가 없어요. 지금처럼 소셜 로그인으로
          계속 이용할 수 있어요.
        </p>
        <Button variant="secondary" fullWidth onClick={props.onClose}>
          닫기
        </Button>
      </div>
    );
  }

  if (step === 'code') {
    return (
      <form onSubmit={props.onSubmitCode} noValidate className="space-y-6">
        <p className={LEAD}>
          {account.email}로 보낸 여섯 자리 숫자를 적어 주세요. 본인 확인 뒤에 바뀌어요.
        </p>
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormGroup>
          <FormLabel variant="line" htmlFor="reauth-code">
            확인 코드
          </FormLabel>
          <Input
            variant="line"
            id="reauth-code"
            name="reauth-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            maxLength={7}
            value={props.code}
            onChange={(e) => props.onCode(e.target.value)}
            error={props.codeError ?? undefined}
            required
          />
        </FormGroup>
        <Button type="submit" fullWidth loading={loading} disabled={!props.code}>
          {loading ? '확인하는 중…' : '비밀번호 바꾸기'}
        </Button>
        <div className="flex items-center justify-between font-sans text-[15px] text-ink-sub">
          <button
            type="button"
            className="min-h-11 underline-offset-4 hover:text-ink hover:underline disabled:opacity-60"
            onClick={props.onResend}
            disabled={props.resending}
          >
            {props.resending ? '보내는 중…' : '메일 다시 보내기'}
          </button>
          <button
            type="button"
            className="min-h-11 underline-offset-4 hover:text-ink hover:underline"
            onClick={props.onBackToForm}
          >
            비밀번호 다시 적기
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={props.onSubmitForm} noValidate className="space-y-5">
      <p className="break-keep font-sans text-[15px] font-medium leading-normal text-ink-sub">
        지금 비밀번호를 확인한 뒤 새 비밀번호로 바꿔요. 바꾸고 나면 모든 기기에서 다시 로그인해요.
      </p>
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormGroup>
        <FormLabel variant="line" htmlFor="current-password">
          지금 비밀번호
        </FormLabel>
        <PasswordInput
          variant="line"
          id="current-password"
          name="current-password"
          autoComplete="current-password"
          value={props.currentPassword}
          onChange={(e) => props.onCurrentPassword(e.target.value)}
          error={props.currentError ?? undefined}
          required
        />
      </FormGroup>
      <FormGroup>
        <FormLabel variant="line" htmlFor="new-password">
          새 비밀번호
        </FormLabel>
        <PasswordInput
          variant="line"
          id="new-password"
          name="new-password"
          autoComplete="new-password"
          placeholder="6자 이상"
          value={props.password}
          onChange={(e) => props.onPassword(e.target.value)}
          required
        />
      </FormGroup>
      <FormGroup>
        <FormLabel variant="line" htmlFor="new-password-confirm">
          새 비밀번호 한 번 더
        </FormLabel>
        <PasswordInput
          variant="line"
          id="new-password-confirm"
          name="new-password-confirm"
          autoComplete="new-password"
          value={props.confirmPassword}
          onChange={(e) => props.onConfirmPassword(e.target.value)}
          error={props.newError ?? undefined}
          required
        />
      </FormGroup>
      <Button
        type="submit"
        fullWidth
        loading={loading}
        disabled={!props.currentPassword || !props.password || !props.confirmPassword}
      >
        {loading ? '바꾸는 중…' : '비밀번호 바꾸기'}
      </Button>
      <p className="font-sans text-[15px] font-medium text-ink-sub">
        Google로 가입했다면 비밀번호가 없어요.
      </p>
    </form>
  );
}

/**
 * 로그인한 채로 비밀번호 바꾸기(예전 /profile/update-password 화면의 동작 그대로).
 *
 * 1) 현재 비밀번호를 다시 넣어 signInWithPassword 로 맞는지 확인한 뒤에야 updateUser 를 부른다 —
 *    자리를 비운 사이 열린 화면에서 바꾸는 일을 막는 첫 관문. 다만 이것은 화면 안의 확인이라,
 *    세션을 훔친 사람이 Auth API 를 직접 부르는 것까지 막지는 못한다.
 * 2) 그 경계는 Supabase Auth 의 **Secure password change**(대시보드 설정)가 맡는다. 켜져 있으면 세션이
 *    오래된(24시간 초과) 사용자의 비밀번호 변경은 이메일로 받은 6자리 코드(nonce) 없이 거절되므로,
 *    그 거절을 받으면 `auth.reauthenticate()` 로 코드를 보내고 입력 단계로 넘어간다.
 */
export default function PasswordChange({ onClose }: { onClose: () => void }) {
  const [account, setAccount] = useState<PasswordAccount>({ state: 'loading' });
  const [step, setStep] = useState<PasswordStep>('form');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const action = useActionLock();
  const loading = action.busy;
  const setLoading = (value: boolean) => (value ? action.acquire() : action.release());
  const navigating = useRef(false);
  const [resending, setResending] = useState(false);
  const router = useRouter();
  const [supabase] = useState(createSupabaseClient);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (cancelled) return;
      if (!user) {
        router.replace('/login?redirect=%2Fsettings');
        return;
      }
      setAccount(
        hasPasswordIdentity(user)
          ? { state: 'password', email: user.email! }
          : { state: 'no-password' }
      );
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, router]);

  /** 바꾸기에 성공한 뒤 — 다른 기기의 세션도 모두 끊고(global) 다시 로그인하게 한다 */
  const finish = async () => {
    await disableAccountPush().catch(() => {
      toast.warning('알림 해제를 완료하지 못했습니다. 다시 로그인한 뒤 알림 설정을 확인해 주세요.');
    });
    toast.success('비밀번호를 바꿨습니다. 새 비밀번호로 다시 로그인해주세요.');
    // Offline cleanup must never prevent ending the login session.
    await disableDevicePush().catch(() => {});
    resetAnalytics();
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      setFormError(
        '비밀번호는 변경됐지만 로그아웃하지 못했어요. 설정의 계정에서 로그아웃한 뒤 새 비밀번호로 로그인해 주세요.'
      );
      return;
    }
    await clearPwaCaches();
    navigating.current = true;
    action.navigate('/login');
    router.replace('/login');
    router.refresh();
  };

  /** Supabase 가 확인 코드를 요구했다 — 이메일로 코드를 보내고 입력 단계로 */
  const requestCode = async (): Promise<boolean> => {
    const { error } = await supabase.auth.reauthenticate();
    if (error) {
      setFormError(describeAuthError('updatePassword', error.message));
      return false;
    }
    return true;
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action.isLocked() || account.state !== 'password') return;

    const currentProblem = currentPassword === '' ? '현재 비밀번호를 입력해주세요.' : null;
    const newProblem =
      validateNewPassword(password, confirmPassword) ??
      (password === currentPassword ? '새 비밀번호는 기존 비밀번호와 달라야 합니다.' : null);
    setCurrentError(currentProblem);
    setNewError(newProblem);
    setFormError(null);
    if (currentProblem || newProblem) return;

    setLoading(true);
    try {
      // 현재 비밀번호 확인 — 맞으면 세션이 새로 발급되지만 같은 계정이라 화면엔 변화가 없다
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: account.email,
        password: currentPassword,
      });
      if (verifyError) {
        if (verifyError.message === 'Invalid login credentials') {
          setCurrentError('현재 비밀번호가 일치하지 않습니다.');
        } else {
          setFormError(describeAuthError('login', verifyError.message));
        }
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        if (needsReauthentication(error)) {
          if (await requestCode()) {
            setStep('code');
            toast.info('본인 확인을 위해 이메일로 6자리 코드를 보냈습니다.');
          }
          return;
        }
        setFormError(describeAuthError('updatePassword', error.message));
        return;
      }
      await finish();
    } catch {
      setFormError('서버와 통신 중 오류가 발생했습니다.');
    } finally {
      if (!navigating.current) setLoading(false);
    }
  };

  const handleCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action.isLocked()) return;
    const nonce = normalizeReauthCode(code);
    if (nonce.length !== 6) {
      setCodeError('이메일로 받은 6자리 코드를 입력해주세요.');
      return;
    }
    setCodeError(null);
    setFormError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password, nonce });
      if (error) {
        if (isReauthenticationCodeInvalid(error)) {
          setCodeError('확인 코드가 맞지 않거나 만료되었습니다. 다시 확인해주세요.');
        } else {
          setFormError(describeAuthError('updatePassword', error.message));
        }
        return;
      }
      await finish();
    } catch {
      setFormError('서버와 통신 중 오류가 발생했습니다.');
    } finally {
      if (!navigating.current) setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resending) return;
    setResending(true);
    try {
      if (await requestCode()) {
        setCode('');
        setCodeError(null);
        toast.success('확인 코드를 다시 보냈습니다.');
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <PasswordFormView
        account={account}
        step={step}
        currentPassword={currentPassword}
        password={password}
        confirmPassword={confirmPassword}
        code={code}
        currentError={currentError}
        newError={newError}
        codeError={codeError}
        formError={formError}
        loading={loading}
        resending={resending}
        onCurrentPassword={(v) => {
          setCurrentPassword(v);
          if (currentError) setCurrentError(null);
        }}
        onPassword={(v) => {
          setPassword(v);
          if (newError) setNewError(null);
        }}
        onConfirmPassword={(v) => {
          setConfirmPassword(v);
          if (newError) setNewError(null);
        }}
        onCode={(v) => {
          setCode(v);
          if (codeError) setCodeError(null);
        }}
        onSubmitForm={handleUpdate}
        onSubmitCode={handleCode}
        onResend={() => void handleResend()}
        onBackToForm={() => {
          setStep('form');
          setCode('');
          setCodeError(null);
          setFormError(null);
        }}
        onClose={onClose}
      />
      <ActionNavigation href={action.destination} />
    </>
  );
}
