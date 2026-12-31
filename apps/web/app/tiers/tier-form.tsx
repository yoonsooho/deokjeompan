'use client';

import { ImagePlus, Images, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { TierDetail } from '@cutlog/contracts';
import { ask } from '../../components/confirm';
import { CupPicture } from '../../components/cup-picture';
import { PhotoZoom } from '../../components/photo-zoom';
import { uploadPhoto } from '../../lib/photo-upload';
import { loginPath } from '../../lib/return-path';
import { tierPath } from '../../lib/tier';
import { maxItems, minItems, photoPlaces, startTierDraft, tierProblem, validTierSize } from '../../lib/tier-draft';
import { connectionError } from '../../lib/connection-error';
import { photoPath } from '../../lib/worldcup';
import { isBlank, readDraft, tidy, writeDraft, type DraftSlot } from '../../lib/worldcup-draft';
import { saveTier } from './actions';

interface Slot extends DraftSlot {
  /** 칸을 빼면 번호가 당겨지므로, 올리는 사진은 번호 대신 이것으로 칸을 찾는다. */
  key: number;
  /** 올리는 중이거나 실패한 사진. 다 올리면 photoId만 남는다. */
  upload?: { file: File; error: string };
}

const accept = 'image/jpeg,image/png,image/webp';
const uploading = ({ upload }: Slot) => Boolean(upload && !upload.error);
const failed = ({ upload }: Slot) => Boolean(upload?.error);

/** 티어표 만들기(tier가 null)와 고치기. 적던 것은 이 탭에 기억해서, 화면이 새로 열리거나 다시 로그인해도 이어서 한다. */
export function TierForm({ accountId, tier }: { accountId: string; tier: TierDetail | null }) {
  const nextKey = useRef(0);
  const withKeys = (list: DraftSlot[]): Slot[] => list.map((slot) => ({ ...slot, key: nextKey.current++ }));
  const [initial] = useState(() => startTierDraft(tier));
  const [title, setTitle] = useState(initial.title);
  const [spoiler, setSpoiler] = useState(initial.spoiler);
  const [slots, setSlots] = useState<Slot[]>(() => withKeys(initial.slots));
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const [problem, setProblem] = useState<{ at: 'title' | number; message: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState<{ name: string; src: string } | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [saving, startSaving] = useTransition();
  /** 사진은 한 장씩 차례로 보낸다. */
  const queue = useRef(Promise.resolve());
  /** 칸마다 지금 기다리는 사진. 바꾸거나 빼서 여기에 없으면 답이 와도 버린다. */
  const wanted = useRef(new Map<number, Slot['upload']>());
  /** 저장했거나 취소해서 더 기억하지 않아도 되는지 */
  const left = useRef(false);
  /** 마지막으로 칸을 뺀 때. 두 번 누르면 당겨진 옆 칸까지 빠지지 않게 한다. */
  const lastRemoved = useRef(-Infinity);
  const router = useRouter();

  const path = tier ? `${tierPath(tier.id)}/edit` : '/tiers/new';
  // 다른 회원이 같은 탭에서 로그인해도 앞사람이 적던 글이 보이지 않게 회원마다 따로 둔다.
  const storageKey = `cutlog:tier-draft:${accountId}:${tier?.id ?? 'new'}`;
  const base = tier ? writeDraft(startTierDraft(tier), '') : '';

  useEffect(() => {
    try {
      const saved = readDraft(sessionStorage.getItem(storageKey), base, validTierSize);
      if (saved) {
        setTitle(saved.title);
        setSpoiler(saved.spoiler);
        setSlots(withKeys(saved.slots));
        setRestored(true);
      }
    } catch {
      // 저장 공간을 막은 브라우저에서는 기억하지 않을 뿐 그대로 만들 수 있다.
    }
    setReady(true);
    // 처음 열 때 한 번만 되살린다.
  }, []);

  useEffect(() => {
    if (!ready || left.current) return;
    try {
      const text = writeDraft({ title, spoiler, slots }, base);
      if (text === writeDraft(initial, base)) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, text);
    } catch {
      // 위와 같다.
    }
  }, [ready, title, spoiler, slots, base, initial, storageKey]);

  function forget() {
    left.current = true;
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // 위와 같다.
    }
  }

  async function startOver() {
    if (!await ask('적던 내용을 지우고 처음부터 다시 할까요?', { ok: '처음부터 다시' })) return;
    setTitle(initial.title);
    setSpoiler(initial.spoiler);
    wanted.current.clear();
    setSlots(withKeys(initial.slots));
    setRestored(false);
    setProblem(null);
    setNotice('');
    setError('');
  }

  const change = (key: number, next: Partial<Slot>) => setSlots((current) => current.map((slot) => slot.key === key ? { ...slot, ...next } : slot));

  /** 이 칸에 사진을 올린다. 기다리는 사이 사진을 바꾸거나 빼거나 칸을 없앴으면 답을 버린다. */
  function send(key: number, file: File) {
    const upload = { file, error: '' };
    wanted.current.set(key, upload);
    change(key, { upload });
    setProblem(null);
    queue.current = queue.current.then(async () => {
      if (wanted.current.get(key) !== upload) return;
      const result = await uploadPhoto(file);
      if (wanted.current.get(key) !== upload) return;
      if ('id' in result) change(key, { photoId: result.id, upload: undefined });
      else {
        change(key, { upload: { file, error: result.message } });
        if (result.login) setNeedLogin(true);
      }
    });
  }

  /** 올리던 사진이 있으면 그것만 빼고 원래 사진으로 돌아간다. 없으면 붙어 있던 사진을 뺀다. */
  function removePhoto({ key, upload }: Slot) {
    wanted.current.delete(key);
    change(key, upload ? { upload: undefined } : { photoId: null });
    setProblem(null);
  }

  function removeSlot(index: number, time: number) {
    if (time - lastRemoved.current < 500) return;
    lastRemoved.current = time;
    wanted.current.delete(slots[index].key);
    setSlots(slots.filter((_, at) => at !== index));
    setProblem(null);
    // 누른 버튼이 사라지므로 그 자리에 온 칸으로 옮긴다.
    requestAnimationFrame(() => document.getElementById(`tier-remove-${Math.min(index, slots.length - 2)}`)?.focus({ preventScroll: true }));
  }

  function addMany(files: File[]) {
    const free = slots.flatMap((slot, index) => !slot.photoId && !uploading(slot) ? [index] : []);
    const { places, extra } = photoPlaces(free, slots.length, files.length);
    const added = withKeys(places.filter((place) => place >= slots.length).map(() => ({ name: '', photoId: null })));
    const all = [...slots, ...added];
    setSlots(all);
    places.forEach((place, index) => send(all[place].key, files[index]));
    setNotice(extra > 0 ? `${maxItems}개까지 넣을 수 있어서 사진 ${extra}장은 넣지 못했어요.` : '');
  }

  function submit() {
    const failure = slots.findIndex(failed);
    // 사진을 못 올려서 빈 칸이 된 것은 "3개 이상"보다 사진부터 알려 준다.
    const wrong = tierProblem({ title, spoiler, slots });
    const photoFirst = failure >= 0 && wrong?.at !== 'title';
    const found = photoFirst ? { at: failure, message: '이 사진을 올리지 못했어요. 다시 올리거나 빼 주세요.' } : wrong;
    setProblem(found);
    setError('');
    if (found) {
      document.getElementById(found.at === 'title' ? 'tier-topic' : `${photoFirst ? 'tier-retry' : 'tier-name'}-${found.at}`)?.focus();
      return;
    }
    startSaving(async () => {
      const result = await saveTier(tier?.id ?? null, {
        title: tidy(title), spoiler, ...(tier && { seen: tier.items.map(({ id }) => id) }),
        items: slots.flatMap((slot, index) => isBlank(slot) ? [] : [{ ...(slot.id && { id: slot.id }), name: tidy(slot.name), photoId: slot.photoId, number: index + 1 }]),
      }).catch((failure: unknown) => ({ message: connectionError(failure), login: false }));
      if ('message' in result) {
        setError(result.message);
        setNeedLogin(result.login);
        return;
      }
      forget();
      router.replace(tierPath(result.id));
    });
  }

  const waiting = slots.filter(uploading).length;
  const filled = slots.filter((slot) => !isBlank(slot)).length;
  const failures = slots.filter(failed).length;

  return <form className="cup-form tier-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
    {restored && <p className="cup-restored" role="status">적던 내용을 이어서 보여 주고 있어요. <button type="button" className="text-button" onClick={startOver}><RotateCcw size={15} aria-hidden="true" /> 처음부터 다시</button></p>}
    <fieldset className="cup-fields" disabled={saving}>
      <label className="field">무엇을 줄 세울까요?
        <input id="tier-topic" value={title} maxLength={40} placeholder="예: 2026년에 본 애니 티어표" autoComplete="off"
          aria-invalid={problem?.at === 'title'} aria-describedby="tier-topic-help"
          onChange={(event) => { setTitle(event.target.value); if (problem?.at === 'title') setProblem(null); }} />
      </label>
      <p id="tier-topic-help" className={problem?.at === 'title' ? 'form-status error' : 'form-help'}>{problem?.at === 'title' ? problem.message : '2~40자로 적어 주세요. 주제에는 스포일러를 쓰지 마세요.'}</p>

      <div className="cup-many">
        <label className="button button-ghost cup-file"><Images size={18} aria-hidden="true" /> 사진 여러 장 고르기
          <input className="sr-only" type="file" accept={accept} multiple onChange={(event) => { addMany([...event.target.files ?? []]); event.target.value = ''; }} />
        </label>
        <p className="form-help">사진 수만큼 칸이 늘어나요. 이름은 안 적어도 돼요. 사진을 누르면 크게 보여요.</p>
        {slots.length > 100 && <p className="form-help">사진은 하루에 100장까지 올릴 수 있어요. 나머지는 티어표를 먼저 만들고 내일 고치기에서 넣어 주세요.</p>}
        {notice && <p className="form-status" role="status">{notice}</p>}
      </div>

      <p className="cup-count">{filled ? `지금 ${filled}개를 넣었어요.` : '아직 넣은 것이 없어요.'} {minItems}개부터 만들 수 있어요.</p>
      <ol className="cup-slots">{slots.map((slot, index) => {
        const wrong = problem?.at === index ? problem.message : '';
        const src = photoPath(slot.photoId);
        const number = `${index + 1}번`;
        return <li key={slot.key} className={wrong ? 'wrong' : undefined}>
          {src ? <button type="button" className="cup-slot-picture" aria-label={`${number} 사진 크게 보기`}
            onClick={() => setZoom({ name: slot.name.trim() || number, src })}><CupPicture key={src} name={slot.name.trim() || number} src={src} sizes="84px" /></button>
            : <span className="cup-slot-picture">{slot.name.trim() && <CupPicture name={slot.name} src={null} sizes="84px" />}</span>}
          <div className="cup-slot-body">
            <label className="field">{number} 이름
              <input id={`tier-name-${index}`} value={slot.name} maxLength={20} placeholder="애니나 캐릭터 이름" autoComplete="off" aria-invalid={Boolean(wrong)} aria-describedby={wrong ? `tier-wrong-${index}` : undefined}
                onChange={(event) => { change(slot.key, { name: event.target.value }); if (wrong) setProblem(null); }} />
            </label>
            {wrong && <p id={`tier-wrong-${index}`} className="form-status error">{wrong}</p>}
            <p className="cup-slot-state" role="status">{uploading(slot) ? '올리는 중' : slot.upload?.error}</p>
            <div className="cup-slot-buttons">
              {failed(slot) && <button id={`tier-retry-${index}`} type="button" className="text-button" onClick={() => send(slot.key, slot.upload!.file)}><RotateCcw size={15} aria-hidden="true" /> <span><span className="sr-only">{number} 사진 </span>다시 올리기</span></button>}
              <label className="text-button cup-file"><ImagePlus size={15} aria-hidden="true" /> <span><span className="sr-only">{number} </span>{slot.photoId || slot.upload ? '사진 바꾸기' : '사진 고르기'}</span>
                <input className="sr-only" type="file" accept={accept} onChange={(event) => { const file = event.target.files?.[0]; if (file) send(slot.key, file); event.target.value = ''; }} />
              </label>
              {(slot.photoId || slot.upload) && <button type="button" className="text-button" onClick={() => removePhoto(slot)}><X size={15} aria-hidden="true" /> <span><span className="sr-only">{number} </span>사진 빼기</span></button>}
              {slots.length > minItems && <button id={`tier-remove-${index}`} type="button" className="text-button" onClick={(event) => removeSlot(index, event.timeStamp)}><Trash2 size={15} aria-hidden="true" /> <span><span className="sr-only">{number} </span>칸 빼기</span></button>}
            </div>
          </div>
        </li>;
      })}</ol>
      {slots.length < maxItems && <button type="button" className="button button-ghost tier-add" onClick={() => {
        setSlots([...slots, ...withKeys([{ name: '', photoId: null }])]);
        requestAnimationFrame(() => document.getElementById(`tier-name-${slots.length}`)?.focus());
      }}><Plus size={18} aria-hidden="true" /> 칸 더하기</button>}
      <p className="form-help">사진 창이 안 열리면 크롬이나 사파리에서 열어 주세요.</p>
      {failures > 1 && <button type="button" className="text-button" onClick={() => { setSlots((current) => current.map((slot) => failed(slot) ? { ...slot, upload: undefined } : slot)); setProblem(null); }}><X size={15} aria-hidden="true" /> 올리지 못한 사진 {failures}장 모두 빼기</button>}

      <label className="checkbox cup-spoiler-check"><input type="checkbox" checked={spoiler} onChange={(event) => setSpoiler(event.target.checked)} /> 스포일러가 있어요</label>
      <p className="form-help">표시하면 목록에서 사진을 가리고, 열기 전에 먼저 알려 줘요.</p>

      <p className="cup-rule">직접 그렸거나 써도 되는 사진만 올려 주세요. 실제 사람의 사진과 야한 사진은 안 돼요.</p>
      <div className="review-actions">
        <button className="button button-primary save-button" type="submit" disabled={waiting > 0}>
          {waiting ? `사진 ${waiting}장을 올리는 중이에요` : saving ? '저장 중…' : tier ? '고치기' : '만들기'}
        </button>
        <Link className="button button-ghost" href={tier ? tierPath(tier.id) : '/tiers'} onClick={forget}>취소</Link>
      </div>
    </fieldset>
    <p className="form-status error" role="alert">{error}</p>
    {needLogin && <p className="cup-login"><Link className="subtle-link" href={loginPath(path)}>로그인하고 이어서 하기</Link></p>}
    {zoom && <PhotoZoom {...zoom} onClose={() => setZoom(null)} />}
  </form>;
}
