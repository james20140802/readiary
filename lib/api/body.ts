import { NextResponse } from 'next/server';

/** 본문을 JSON 객체로 읽지 못했을 때 돌려주는 문구 */
export const INVALID_BODY_MESSAGE = '요청 내용을 읽지 못했어요.';

/**
 * 필드 값은 예전 `await req.json()`처럼 각 라우트가 검사한다 — 여기서는 본문의 모양만 확인한다.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JsonObject = Record<string, any>;

/**
 * 요청 본문을 JSON 객체로 읽는다. 본문이 없거나, JSON이 깨졌거나,
 * 객체가 아닌 값(null·배열·숫자·문자열)이면 null을 돌려준다 — 호출한 쪽은 400으로 답한다.
 */
export async function readJsonObject(request: Request): Promise<JsonObject | null> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as JsonObject;
}

/** 본문을 읽지 못한 요청에 대한 400 응답 */
export function invalidBody() {
  return NextResponse.json({ error: INVALID_BODY_MESSAGE }, { status: 400 });
}
