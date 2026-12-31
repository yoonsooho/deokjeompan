import type { TierDetail } from '@cutlog/contracts';
import { emptySlots, isBlank, tidy, type CupDraft } from './worldcup-draft.ts';

/** 티어표 만들기 화면의 입력 확인. 적던 글 기억하기는 worldcup-draft.ts를 함께 쓴다. */

export const minItems = 3;
export const maxItems = 128;

export const startTierDraft = (tier: TierDetail | null): CupDraft => tier
  ? { title: tier.title, spoiler: tier.spoiler, slots: tier.items.map(({ id, name, photoId }) => ({ id, name, photoId })) }
  : { title: '', spoiler: false, slots: emptySlots(8) };

export const validTierSize = (count: number) => count >= minItems && count <= maxItems;

/** 처음으로 고쳐야 할 곳. at은 'title'이나 칸 번호(0부터). 이름과 사진 중 하나만 있어도 된다. */
export function tierProblem({ title, slots }: CupDraft): { at: 'title' | number; message: string } | null {
  const { length } = tidy(title);
  if (length < 2 || length > 40) return { at: 'title', message: '주제를 2~40자로 적어 주세요.' };
  const names = slots.map(({ name }) => tidy(name));
  for (const [at, name] of names.entries()) {
    if (name.length > 20) return { at, message: '이름은 20자까지 적을 수 있어요.' };
    const same = name ? names.indexOf(name) : at;
    if (same < at) return { at, message: `${same + 1}번과 이름이 같아요. 다르게 적어 주세요.` };
  }
  if (slots.filter((slot) => !isBlank(slot)).length < minItems) return { at: slots.findIndex(isBlank), message: `${minItems}개 이상 넣어 주세요.` };
  return null;
}

/** 고른 사진이 들어갈 칸 번호. 사진이 없는 칸부터 채우고, 모자라면 새 칸 번호를 준다. extra는 들어갈 곳이 없는 사진 수 */
export function photoPlaces(free: number[], slotCount: number, photoCount: number): { places: number[]; extra: number } {
  const added = Math.min(Math.max(0, photoCount - free.length), maxItems - slotCount);
  const places = [...free.slice(0, photoCount), ...Array.from({ length: added }, (_, index) => slotCount + index)];
  return { places, extra: photoCount - places.length };
}
