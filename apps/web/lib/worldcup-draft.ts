import type { WorldcupDetail, WorldcupSize } from '@cutlog/contracts';
import { cupSize, cupSizes } from './worldcup.ts';

/** 월드컵 만들기 화면의 입력 확인과, 적던 내용 기억하기 */

export interface DraftSlot {
  /** 고칠 때 원래 있던 후보의 이름표 */
  id?: string;
  name: string;
  photoId: string | null;
}

export interface CupDraft {
  title: string;
  spoiler: boolean;
  slots: DraftSlot[];
}

export const emptySlots = (count: number): DraftSlot[] => Array.from({ length: count }, () => ({ name: '', photoId: null }));

export const startDraft = (cup: WorldcupDetail | null): CupDraft => cup
  ? { title: cup.title, spoiler: cup.spoiler, slots: resizeSlots<DraftSlot>(cup.candidates.map(({ id, name, photoId }) => ({ id, name, photoId })), cup.size, () => ({ name: '', photoId: null })) }
  : { title: '', spoiler: false, slots: emptySlots(8) };

/** 서버가 세는 것과 같은 방법으로 다듬는다. (worldcups.controller.ts) */
export const tidy = (text: string) => text.normalize('NFC').trim();

/** 이름도 사진도 없는 칸. 저장할 때 뺀다. */
export const isBlank = ({ name, photoId }: DraftSlot) => !tidy(name) && !photoId;

/** 처음으로 고쳐야 할 곳. at은 'title'이나 후보 칸 번호(0부터) */
export function draftProblem({ title, slots }: CupDraft): { at: 'title' | number; message: string } | null {
  const { length } = tidy(title);
  if (length < 2 || length > 40) return { at: 'title', message: '주제를 2~40자로 적어 주세요.' };
  const names = slots.map(({ name }) => tidy(name));
  for (const [at, name] of names.entries()) {
    if (isBlank(slots[at])) continue;
    if (!name) return { at, message: `${at + 1}번 이름을 적어 주세요.` };
    if (name.length > 20) return { at, message: '이름은 20자까지 적을 수 있어요.' };
    const same = names.indexOf(name);
    if (same < at) return { at, message: `${same + 1}번과 이름이 같아요. 다르게 적어 주세요.` };
  }
  if (slots.filter((slot) => !isBlank(slot)).length < 3) return { at: slots.findIndex(isBlank), message: '후보를 3개 이상 적어 주세요.' };
  return null;
}

/** 저장하기 전에 물어볼 것. 부전승이 생기거나, 고른 강보다 작아지거나, 있던 후보를 뺄 때다. 없으면 null. original은 고치기 전 후보의 id들이고, 새로 만들면 null */
export function saveQuestion(slots: DraftSlot[], original: string[] | null): { title: string; body: string } | null {
  const kept = slots.filter((slot) => !isBlank(slot));
  const count = kept.length;
  const size = cupSize(count);
  const verb = original === null ? '만들까요' : '바꿀까요';
  const removed = original?.filter((id) => !kept.some((slot) => slot.id === id)).length ?? 0;
  const parts: string[] = [];
  let title = '';
  if (count !== slots.length && count !== original?.length) {
    title = size < slots.length ? `${size}강으로 ${verb}?` : `부전승을 넣어 ${verb}?`;
    parts.push((size < slots.length ? `후보가 ${count}개라 ${slots.length}강 대신 ${size}강이 돼요.` : `후보가 ${count}개라 ${size}강을 다 채우지 못했어요.`)
      + (count === size ? ' 부전승은 없어요.' : ' 짝이 안 맞는 판마다 후보 하나를 무작위로 뽑아 다음 판으로 바로 올려요.'));
  }
  if (removed) {
    title = `후보 ${removed}개를 뺄까요?`;
    parts.unshift('뺀 후보가 받은 표는 사라지고 되돌릴 수 없어요.');
  }
  return title ? { title, body: parts.join('\n\n') } : null;
}

/** 몇 강인지 바꾼다. 줄이면 뒤 칸은 없어진다. */
export const resizeSlots = <T extends DraftSlot>(slots: T[], size: WorldcupSize, empty: () => T): T[] =>
  Array.from({ length: size }, (_, index) => slots[index] ?? empty());

/** 기억해 둔 글(JSON)을 되살린다. base가 다르면(그 사이 다른 탭에서 고쳤으면) 버린다. */
export function readDraft(text: string | null, base: string, validSize = (count: number) => (cupSizes as number[]).includes(count)): CupDraft | null {
  if (!text) return null;
  try {
    const saved = JSON.parse(text);
    if (saved.base !== base || typeof saved.title !== 'string' || typeof saved.spoiler !== 'boolean' || !validSize(saved.slots?.length)) return null;
    const slots = (saved.slots as Partial<DraftSlot>[]).map(({ id, name, photoId }) => ({
      ...(typeof id === 'string' && { id }), name: typeof name === 'string' ? name : '', photoId: typeof photoId === 'string' ? photoId : null,
    }));
    return { title: saved.title, spoiler: saved.spoiler, slots };
  } catch {
    return null;
  }
}

export const writeDraft = ({ title, spoiler, slots }: CupDraft, base: string) =>
  JSON.stringify({ base, title, spoiler, slots: slots.map(({ id, name, photoId }) => ({ id, name, photoId })) });

/** 긴 쪽이 max를 넘지 않게 줄인 크기. 작은 사진은 키우지 않는다. */
export function fitSize(width: number, height: number, max = 800) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
