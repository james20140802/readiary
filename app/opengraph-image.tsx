import { readFile } from 'fs/promises';
import { join } from 'path';
import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Readiary — 읽은 자리에 한 장 겹쳐 두세요';

/**
 * 링크를 붙였을 때 뜨는 사이트 기본 그림 — 첫 화면의 첫 문장을 일기장 종이 위에 놓는다.
 * 자기 그림이 있는 화면(공유 문장)은 그쪽 것을 쓴다. 색은 라이트 토큰 값(paper·ink·ink-sub·hairline·accent)이다.
 */
export default async function OgImage() {
  const fontData = await readFile(join(process.cwd(), 'app', 'fonts', 'MaruBuri-Regular.woff'));

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#F4F0E8',
          padding: '72px 80px',
          fontFamily: 'MaruBuri',
        }}
      >
        <div style={{ display: 'flex' }}>
          <div style={{ display: 'flex', width: 3, backgroundColor: '#2D5FB8', marginRight: 36 }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 76, lineHeight: 1.4, color: '#221E1A' }}>
              읽은 자리에
            </div>
            <div style={{ display: 'flex', fontSize: 76, lineHeight: 1.4, color: '#221E1A' }}>
              한 장 겹쳐 두세요
            </div>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            borderTop: '1px solid #E0D9CC',
            paddingTop: 28,
          }}
        >
          <div style={{ display: 'flex', fontSize: 27, color: '#6B645A' }}>
            마음에 남은 문장을 적어 두면, 다시 만나요
          </div>
          <div style={{ display: 'flex', fontSize: 21, letterSpacing: '0.16em', color: '#9E968A' }}>
            READIARY
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: 'MaruBuri', data: fontData, style: 'normal', weight: 400 }] }
  );
}
