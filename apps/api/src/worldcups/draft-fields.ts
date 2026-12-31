/** 월드컵과 티어표의 주소와 입력을 읽는 함수 */

export const parsePage = (value: unknown) => typeof value === 'string' && /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1;

export const fieldsOf = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;

/** 앞뒤 빈칸을 뺀 한 줄 글. 길이가 맞지 않거나 보이는 글자가 없으면 null */
export function line(value: unknown, min: number, max: number): string | null {
  const result = typeof value === 'string' ? value.normalize('NFC').trim() : '';
  const visible = /[^\p{Cc}\p{Cf}\p{Z}\u115f\u1160\u2800\u3164\uffa0]/u.test(result);
  return visible && !/\p{Cc}/u.test(result) && result.length >= min && result.length <= max ? result : null;
}

/** 화면에서 본 칸 번호. 빈 칸을 빼고 보내므로 순서와 다를 수 있다. 없거나 이상하면 순서로 센다. */
export const slotNumber = (value: unknown, index: number): number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 128 ? value as number : index + 1;
