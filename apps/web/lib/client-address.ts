import { headers } from 'next/headers';

/** 앞단의 Caddy가 적어 준 접속 주소. API가 무차별 시도와 도배를 막을 때 쓴다. */
export async function clientAddress() {
  return (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}
