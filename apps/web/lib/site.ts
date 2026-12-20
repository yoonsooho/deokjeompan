/**
 * 사이트의 공개 주소. sitemap, robots, canonical처럼 전체 주소(https://...)가 필요한 곳에서 쓴다.
 * 서버에서는 compose.yaml의 SITE_URL(예: https://54-181-0-164.sslip.io)이 들어온다.
 */
export function siteUrl() {
  return (process.env.SITE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');
}
