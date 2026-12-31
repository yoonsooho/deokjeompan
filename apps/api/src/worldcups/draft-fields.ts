/** 월드컵과 티어표의 주소와 입력을 읽는 함수 */

export const parsePage = (value: unknown) => typeof value === 'string' && /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1;

export const fieldsOf = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;

/** 앞뒤 빈칸을 뺀 한 줄 글. 길이가 맞지 않거나 보이는 글자가 없으면 null */
export function line(value: unknown, min: number, max: number): string | null {
  const result = typeof value === 'string' ? value.normalize('NFC').trim() : '';
  const visible = /[^\p{Cc}\p{Cf}\p{Z}\u115f\u1160\u2800\u3164\uffa0]/u.test(result);
  return visible && !/\p{Cc}/u.test(result) && result.length >= min && result.length <= max ? result : null;
}
