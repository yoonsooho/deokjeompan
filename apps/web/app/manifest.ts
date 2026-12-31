import type { MetadataRoute } from 'next';

/** 휴대폰 홈 화면에 앱처럼 추가할 때 쓰는 이름과 아이콘 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '덕점판', short_name: '덕점판', description: '애니 덕력 테스트로 친구와 겨루고 감상을 남기는 곳',
    lang: 'ko', start_url: '/', display: 'standalone', background_color: '#f1f9ff', theme_color: '#4cc3ff',
    icons: [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  };
}
