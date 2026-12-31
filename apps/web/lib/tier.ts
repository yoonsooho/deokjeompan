/** 티어표: 줄, 줄에 넣기, 친구에게 보내는 링크. 넣은 결과는 서버에 저장하지 않는다. */

export interface Tier {
  name: string;
  /** tierColors의 번호 */
  color: number;
  /** 넣은 순서대로 후보 id */
  items: string[];
}

/** 링크에 번호로 담기므로 순서를 바꾸지 않는다. */
export const tierColors = [
  { name: '분홍', value: '#ff9aa8' }, { name: '주황', value: '#ffbf80' }, { name: '노랑', value: '#ffe066' }, { name: '초록', value: '#a5e6a1' },
  { name: '하늘', value: '#93d8ff' }, { name: '보라', value: '#cbb6ff' }, { name: '회색', value: '#d9dee8' }, { name: '하양', value: '#ffffff' },
];

export const minTiers = 2;
export const maxTiers = 8;
export const maxTierName = 10;

export const defaultTiers = (): Tier[] => ['S', 'A', 'B', 'C', 'D'].map((name, color) => ({ name, color, items: [] }));

/** 이름을 비워 둔 줄은 "1번 줄"로 부른다. */
export const tierName = ({ name }: Tier, index: number) => name.trim() || `${index + 1}번 줄`;

export const placedCount = (tiers: Tier[]) => tiers.reduce((sum, { items }) => sum + items.length, 0);

/** 후보를 줄에 넣는다. 다른 줄에 있었으면 옮긴다. to가 null이면 뺀다. */
export const place = (tiers: Tier[], id: string, to: number | null): Tier[] => tiers.map((tier, index) => {
  if (index === to) return tier.items.includes(id) ? tier : { ...tier, items: [...tier.items, id] };
  return tier.items.includes(id) ? { ...tier, items: tier.items.filter((item) => item !== id) } : tier;
});

const cleanName = (name: string) => name.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();

/** 후보 id를 짧게 줄인 다섯 글자. 128개를 모두 담아도 링크가 너무 길지 않게 한다. */
function codeOf(id: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(36).padStart(7, '0').slice(-5);
}

/** 회원이 만든 티어표의 id나, 덕점판이 만든 'strongest'를 받는다. */
export const tierPath = (id: string) => `/tiers/${encodeURIComponent(id)}`;

/** 이름 없이 사진만 올린 것은 번호로 부른다. */
export const itemLabel = (name: string, index: number) => name || `${index + 1}번`;

/** 내 티어표가 담긴 링크. 하나도 안 넣었으면 빈 티어표로 간다. */
export function tierLink(id: string, tiers: Tier[]) {
  if (!placedCount(tiers)) return tierPath(id);
  const query = new URLSearchParams({ tier: tiers.map(({ items }) => items.map(codeOf).join('')).join('.') });
  const base = defaultTiers();
  const changed = tiers.length !== base.length || tiers.some(({ name, color }, index) => cleanName(name) !== base[index].name || color !== index);
  if (changed) tiers.forEach(({ name, color }) => query.append('row', `${color}${cleanName(name)}`));
  return `${tierPath(id)}?${query}`;
}

const validRow = (name: unknown, color: unknown): color is number =>
  typeof name === 'string' && name.length <= maxTierName && Number.isInteger(color) && (color as number) >= 0 && (color as number) < tierColors.length;

/** 링크에 담긴 친구의 티어표. 잘못됐거나 남은 후보가 없으면 null. 그사이 없어진 후보는 뺀다. */
export function readTierLink({ tier, row }: { tier?: string | string[]; row?: string | string[] }, ids: string[]): Tier[] | null {
  if (typeof tier !== 'string' || !/^[0-9a-z.]{1,700}$/.test(tier)) return null;
  const parts = tier.split('.');
  const rows = row === undefined ? defaultTiers() : [row].flat().map((text) => ({ name: cleanName(text.slice(1)), color: /^\d/.test(text) ? Number(text[0]) : -1, items: [] }));
  if (rows.length !== parts.length || rows.length < minTiers || rows.length > maxTiers || !rows.every(({ name, color }) => validRow(name, color))) return null;
  const known = new Map(ids.map((id) => [codeOf(id), id]));
  const tiers = rows.map(({ name, color }, index) => ({
    name, color, items: (parts[index].match(/.{5}/g) ?? []).flatMap((code) => {
      const id = known.get(code);
      // 한 번 쓴 후보는 빼서 두 줄에 나오지 않게 한다.
      known.delete(code);
      return id ? [id] : [];
    }),
  }));
  return placedCount(tiers) ? tiers : null;
}

/** 이 탭에 기억해 둔 티어표(JSON). 망가졌으면 null, 그사이 없어진 후보는 뺀다. */
export function readTiers(text: string | null, ids: string[]): Tier[] | null {
  if (!text) return null;
  try {
    const saved: unknown = JSON.parse(text);
    if (!Array.isArray(saved) || saved.length < minTiers || saved.length > maxTiers) return null;
    const left = new Set(ids);
    return saved.map(({ name, color, items }) => {
      if (!validRow(name, color) || !Array.isArray(items)) throw new Error('모양이 다르다');
      return { name, color, items: items.filter((id) => left.delete(id)) };
    });
  } catch {
    return null;
  }
}
