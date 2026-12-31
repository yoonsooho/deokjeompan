import type { WorldcupDetail, WorldcupSize } from '@cutlog/contracts';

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
  ? { title: cup.title, spoiler: cup.spoiler, slots: cup.candidates.map(({ id, name, photoId }) => ({ id, name, photoId })) }
  : { title: '', spoiler: false, slots: emptySlots(8) };

/** 서버가 세는 것과 같은 방법으로 다듬는다. (worldcups.controller.ts) */
export const tidy = (text: string) => text.normalize('NFC').trim();

/** 처음으로 고쳐야 할 곳. at은 'title'이나 후보 칸 번호(0부터) */
export function draftProblem({ title, slots }: CupDraft): { at: 'title' | number; message: string } | null {
  const { length } = tidy(title);
  if (length < 2 || length > 40) return { at: 'title', message: '주제를 2~40자로 적어 주세요.' };
  const names = slots.map(({ name }) => tidy(name));
  for (const [at, name] of names.entries()) {
    if (!name) return { at, message: `${at + 1}번 이름을 적어 주세요.` };
    if (name.length > 20) return { at, message: '이름은 20자까지 적을 수 있어요.' };
    const same = names.indexOf(name);
    if (same < at) return { at, message: `${same + 1}번과 이름이 같아요. 다르게 적어 주세요.` };
  }
  return null;
}

/** 인원을 바꾼다. 줄이면 뒤 칸은 없어진다. */
export const resizeSlots = <T extends DraftSlot>(slots: T[], size: WorldcupSize, empty: () => T): T[] =>
  Array.from({ length: size }, (_, index) => slots[index] ?? empty());

/** 기억해 둔 글(JSON)을 되살린다. base가 다르면(그 사이 다른 탭에서 고쳤으면) 버린다. */
export function readDraft(text: string | null, base: string): CupDraft | null {
  if (!text) return null;
  try {
    const saved = JSON.parse(text);
    if (saved.base !== base || typeof saved.title !== 'string' || typeof saved.spoiler !== 'boolean' || ![8, 16].includes(saved.slots?.length)) return null;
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
