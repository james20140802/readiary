'use client';
import ActionNavigation from '@/components/ui/ActionNavigation';

import { useActionLock } from '@/hooks/useActionLock';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { resetAnalytics } from '@/lib/analytics/client';
import { createSupabaseClient } from '@/lib/supabase/client';
import { disableAccountPush, disableDevicePush } from '@/lib/push/browser';
import { clearPwaCaches } from '@/lib/pwa/clear-caches';
import Button from '@/components/ui/Button';
import FormGroup from '@/components/ui/FormGroup';
import FormLabel from '@/components/ui/FormLabel';
import FormAlert from '@/components/ui/FormAlert';
import AuthFrame from '@/components/auth/AuthFrame';
import PasswordInput from '@/components/auth/PasswordInput';
import {
  NETWORK_ERROR_MESSAGE,
  describeAuthError,
  validateNewPassword,
} from '@/lib/auth/authErrors';
import { hasRecoveryMethod } from '@/lib/auth/recoverySession';

type Gate = 'checking' | 'allowed' | 'denied';

/**
 * 비밀번호 재설정 링크의 착지. 링크로 방금 만들어진 복구 세션(JWT amr의 recovery·otp·magiclink,
 * 최근 1시간)에서만 열린다 —
 * 일반 로그인 세션으로 열리면 현재 비밀번호 없이 바꾸는 길이 되므로, 그 경우는 프로필의
 * 비밀번호 변경(현재 비밀번호 확인)으로 안내한다.
 */
export default function UpdatePasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const action = useActionLock();
  const loading = action.busy;
  const setLoading = (value: boolean) => (value ? action.acquire() : action.release());
  const navigating = useRef(false);
  const [gate, setGate] = useState<Gate>('checking');
  const [hasSession, setHasSession] = useState(false);
  const router = useRouter();
  const supabase = createSupabaseClient();

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      const { data, error } = await supabase.auth.getClaims();
      if (cancelled) return;
      const claims = error ? null : data?.claims;
      setHasSession(!!claims);
      setGate(hasRecoveryMethod(claims) ? 'allowed' : 'denied');
    };
    check();

    // 구형(implicit) 링크는 브라우저가 해시를 읽어 세션을 세우면서 이 이벤트를 낸다
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setHasSession(true);
        setGate('allowed');
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action.isLocked()) return;

    const problem = validateNewPassword(password, confirmPassword);
    setFieldError(problem);
    setFormError(null);
    if (problem) return;

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFormError(describeAuthError('updatePassword', error));
        return;
      }
      await disableAccountPush().catch(() => {
        toast.warning(
          '알림 해제를 완료하지 못했습니다. 다시 로그인한 뒤 알림 설정을 확인해 주세요.'
        );
      });
      toast.success('비밀번호를 바꿨습니다. 새 비밀번호로 로그인해주세요.');
      // 재설정은 계정 탈취 뒤 되찾는 길이기도 하다 — 다른 기기의 세션까지 모두 끊는다(global)
      // Offline cleanup must never prevent ending the login session.
      await disableDevicePush().catch(() => {});
      resetAnalytics();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setFormError(
          '비밀번호는 변경됐지만 로그아웃하지 못했어요. 프로필에서 로그아웃한 뒤 새 비밀번호로 로그인해 주세요.'
        );
        return;
      }
      await clearPwaCaches();
      navigating.current = true;
      action.navigate('/login');
      router.replace('/login');
      router.refresh();
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    } finally {
      if (!navigating.current) setLoading(false);
    }
  };

  if (gate === 'checking') {
    return (
      <AuthFrame title="새 비밀번호">
        <p role="status" className="mt-5 font-sans text-caption text-ink-sub">
          링크를 확인하고 있어요.
        </p>
        <ActionNavigation href={action.destination} />
      </AuthFrame>
    );
  }

  if (gate === 'denied') {
    return (
      <AuthFrame
        title="새 비밀번호"
        lead="비밀번호 찾기 메일의 링크로 들어왔을 때만 열리는 화면이에요."
        footer={<Link href="/login">로그인으로</Link>}
      >
        <div className="mt-5 space-y-5">
          <p className="break-keep font-sans text-body text-ink-sub">
            {hasSession
              ? '이미 로그인되어 있어요. 비밀번호를 바꾸려면 프로필에서 지금 비밀번호를 확인한 뒤 바꿔 주세요.'
              : '링크가 만료됐거나 이미 쓰였다면 비밀번호 찾기를 다시 요청해 주세요.'}
          </p>
          <Button asChild variant="secondary" fullWidth>
            <Link href={hasSession ? '/profile/update-password' : '/reset-password'}>
              {hasSession ? '프로필에서 비밀번호 바꾸기' : '비밀번호 찾기 다시 하기'}
            </Link>
          </Button>
        </div>
        <ActionNavigation href={action.destination} />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="새 비밀번호"
      lead="앞으로 쓸 비밀번호를 정해 주세요. 바꾸면 다른 기기의 알림은 꺼지고, 새 비밀번호로 다시 로그인해요."
    >
      <form onSubmit={handleUpdate} noValidate className="space-y-5">
        {formError && <FormAlert>{formError}</FormAlert>}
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
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldError) setFieldError(null);
            }}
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
            placeholder="한 번 더"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldError) setFieldError(null);
            }}
            error={fieldError ?? undefined}
            required
          />
        </FormGroup>
        <Button
          type="submit"
          fullWidth
          loading={loading}
          disabled={!password || !confirmPassword}
          className="!mt-6"
        >
          {loading ? '바꾸는 중...' : '바꾸기'}
        </Button>
      </form>
      <ActionNavigation href={action.destination} />
    </AuthFrame>
  );
}
