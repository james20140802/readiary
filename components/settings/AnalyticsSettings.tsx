'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import { setAnalyticsOptOut } from '@/lib/analytics/client';
import { createSupabaseClient } from '@/lib/supabase/client';
import { Meta, SwitchRow } from './SettingsParts';

type Load = 'loading' | 'failed' | 'ready';

/**
 * 이용 분석 보내지 않기 — 계정에 저장해 다른 기기에서도 지켜지고,
 * 저장이 성공한 뒤에야 이 기기의 분석을 끄거나 켠다.
 * lib/analytics/settings.ts는 서버 전용이라 RPC를 브라우저 클라이언트로 직접 부른다.
 */
export default function AnalyticsSettings() {
  const [load, setLoad] = useState<Load>('loading');
  const [optedOut, setOptedOut] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const fetchValue = useCallback(async () => {
    setLoad('loading');
    try {
      const { data, error: err } = await createSupabaseClient().rpc(
        'ensure_analytics_settings' as never
      );
      const row = (Array.isArray(data) ? data[0] : data) as { opted_out?: unknown } | null;
      if (err || typeof row?.opted_out !== 'boolean') throw new Error('load failed');
      setOptedOut(row.opted_out);
      setLoad('ready');
    } catch {
      setLoad('failed');
    }
  }, []);

  useEffect(() => {
    // 마운트 때 한 번 읽는다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchValue();
  }, [fetchValue]);

  const change = async (next: boolean) => {
    setSaving(true);
    setError(false);
    try {
      const { error: err } = await createSupabaseClient().rpc(
        'set_analytics_opt_out' as never,
        {
          p_opted_out: next,
        } as never
      );
      if (err) throw new Error('save failed');
      setOptedOut(next);
      setAnalyticsOptOut(next);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3">
      {load === 'loading' && (
        <p role="status" className="font-sans text-[14px] font-medium text-ink-sub">
          이용 분석 설정을 확인하고 있어요
        </p>
      )}
      {load === 'failed' && (
        <>
          <p role="alert" className="font-sans text-[14px] font-medium text-ink-sub">
            이용 분석 설정을 불러오지 못했어요.
          </p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => void fetchValue()}>
            다시 시도
          </Button>
        </>
      )}
      {load === 'ready' && (
        <SwitchRow
          title="이용 분석 보내지 않기"
          hint="켜면 이 계정의 이용 기록을 Readiary 개선을 위한 분석에 보내지 않아요. 다른 기기에서도 지켜져요."
          checked={optedOut}
          onChange={(next) => void change(next)}
          disabled={saving}
          last
        />
      )}
      {error && (
        <p role="alert" className="mt-2 font-sans text-caption font-medium text-danger">
          저장하지 못했어요. 다시 시도해 주세요.
        </p>
      )}
      <Meta className="mt-3">
        어떤 정보를 어떻게 쓰는지는{' '}
        <Link href="/privacy" className="underline underline-offset-4">
          개인정보처리방침 제7조
        </Link>
        에서 볼 수 있어요.
      </Meta>
    </div>
  );
}
