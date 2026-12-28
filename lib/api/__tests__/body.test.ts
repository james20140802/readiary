import { describe, expect, it } from 'vitest';
import { INVALID_BODY_MESSAGE, invalidBody, readJsonObject } from '../body';

const req = (body?: string) =>
  new Request('https://www.readiary.net/api/x', { method: 'POST', body });

describe('readJsonObject', () => {
  it('JSON 객체는 그대로 읽는다', async () => {
    expect(await readJsonObject(req('{"a":1}'))).toEqual({ a: 1 });
  });

  it.each([
    ['본문이 없을 때', undefined],
    ['빈 문자열', ''],
    ['깨진 JSON', '{"a":'],
    ['JSON null', 'null'],
    ['배열', '[1,2]'],
    ['숫자', '3'],
    ['문자열', '"x"'],
  ])('%s은(는) null을 돌려준다', async (_label, body) => {
    expect(await readJsonObject(req(body))).toBeNull();
  });
});

describe('invalidBody', () => {
  it('400과 정해 둔 문구로 답한다', async () => {
    const res = invalidBody();
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: INVALID_BODY_MESSAGE });
  });
});
