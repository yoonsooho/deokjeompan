'use client';

import { ImagePlus, Images, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { WorldcupDetail, WorldcupSize } from '@cutlog/contracts';
import { ask } from '../../components/confirm';
import { CupPicture } from '../../components/cup-picture';
import { PhotoZoom } from '../../components/photo-zoom';
import { uploadPhoto } from '../../lib/photo-upload';
import { loginPath } from '../../lib/return-path';
import { cupSizes, photoPath, userCupPath } from '../../lib/worldcup';
import { draftProblem, isBlank, readDraft, resizeSlots, saveQuestion, startDraft, tidy, writeDraft, type DraftSlot } from '../../lib/worldcup-draft';
import { connectionError } from '../../lib/connection-error';
import { saveWorldcup } from './actions';

interface Slot extends DraftSlot {
  /** 올리는 중이거나 실패한 사진. 다 올리면 photoId만 남는다. */
  upload?: { file: File; error: string };
}

const accept = 'image/jpeg,image/png,image/webp';
const emptySlot = (): Slot => ({ name: '', photoId: null });
const uploading = ({ upload }: Slot) => Boolean(upload && !upload.error);
const failed = ({ upload }: Slot) => Boolean(upload?.error);

/** 월드컵 만들기(cup이 null)와 고치기. 적던 것은 이 탭에 기억해서, 화면이 새로 열리거나 다시 로그인해도 이어서 한다. */
export function CupForm({ accountId, cup }: { accountId: string; cup: WorldcupDetail | null }) {
  const [initial] = useState(() => startDraft(cup));
  const [title, setTitle] = useState(initial.title);
  const [spoiler, setSpoiler] = useState(initial.spoiler);
  const [slots, setSlots] = useState<Slot[]>(initial.slots);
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
  const router = useRouter();

  const path = cup ? `${userCupPath(cup.id)}/edit` : '/worldcups/new';
  // 다른 회원이 같은 탭에서 로그인해도 앞사람이 적던 글이 보이지 않게 회원마다 따로 둔다.
  const storageKey = `cutlog:worldcup:${accountId}:${cup?.id ?? 'new'}`;
  const base = cup ? writeDraft(startDraft(cup), '') : '';

  useEffect(() => {
    try {
      const saved = readDraft(sessionStorage.getItem(storageKey), base);
      if (saved) {
        setTitle(saved.title);
        setSpoiler(saved.spoiler);
        setSlots(saved.slots);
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
    setSlots(initial.slots);
    setRestored(false);
    setProblem(null);
    setNotice('');
    setError('');
  }

  const change = (at: number, next: Partial<Slot>) => setSlots((current) => current.map((slot, index) => index === at ? { ...slot, ...next } : slot));

  /** 이 칸에 사진을 올린다. 기다리는 사이 사진을 바꾸거나 빼거나 칸을 없앴으면 답을 버린다. */
  function send(at: number, file: File) {
    const upload = { file, error: '' };
    wanted.current.set(at, upload);
    change(at, { upload });
    setProblem((current) => current?.at === at ? null : current);
    queue.current = queue.current.then(async () => {
      if (wanted.current.get(at) !== upload) return;
      const result = await uploadPhoto(file);
      if (wanted.current.get(at) !== upload) return;
      if ('id' in result) change(at, { photoId: result.id, upload: undefined });
      else {
        change(at, { upload: { file, error: result.message } });
        if (result.login) setNeedLogin(true);
      }
    });
  }

  /** 올리던 사진이 있으면 그것만 빼고 원래 사진으로 돌아간다. 없으면 붙어 있던 사진을 뺀다. */
  function removePhoto(at: number) {
    wanted.current.delete(at);
    change(at, slots[at].upload ? { upload: undefined } : { photoId: null });
  }

  /** 전에 받은 1등 선택이 새 후보에게 넘어가지 않게, 원래 후보의 id까지 비운다. */
  function clearSlot(at: number) {
    wanted.current.delete(at);
    setSlots((current) => current.map((slot, index) => index === at ? emptySlot() : slot));
    setProblem(null);
    document.getElementById(`cup-name-${at}`)?.focus();
  }

  function addMany(files: File[]) {
    const empty = slots.flatMap((slot, index) => !slot.photoId && !uploading(slot) ? [index] : []);
    files.slice(0, empty.length).forEach((file, index) => send(empty[index], file));
    const extra = files.length - empty.length;
    setNotice(extra > 0 ? `빈 칸이 모자라서 사진 ${extra}장은 넣지 못했어요.` : '');
  }

  async function resize(size: WorldcupSize) {
    const filled = slots.slice(size).some((slot) => slot.name.trim() || slot.photoId || slot.upload);
    if (filled && !await ask('적은 후보를 지울까요?', { body: `${size + 1}번부터 ${slots.length}번까지 적은 이름과 사진이 지워져요.`, ok: '지우기', cancel: '그대로 두기' })) return;
    for (const at of wanted.current.keys()) if (at >= size) wanted.current.delete(at);
    setSlots((current) => resizeSlots(current, size, emptySlot));
    setProblem(null);
  }

  async function submit() {
    const wrong = draftProblem({ title, spoiler, slots });
    const failure = slots.findIndex(failed);
    const found = wrong ?? (failure >= 0 ? { at: failure, message: '이 사진을 올리지 못했어요. 다시 올리거나 빼 주세요.' } : null);
    setProblem(found);
    setError('');
    if (found) {
      document.getElementById(found.at === 'title' ? 'cup-topic' : `${wrong ? 'cup-name' : 'cup-retry'}-${found.at}`)?.focus();
      return;
    }
    const original = cup && cup.candidates.map(({ id }) => id);
    const question = saveQuestion(slots, original);
    if (question && !await ask(question.title, { body: question.body, ok: cup ? '이대로 고치기' : '이대로 만들기', cancel: cup ? '더 고치기' : '더 채우기' })) {
      document.getElementById(`cup-name-${slots.findIndex(isBlank)}`)?.focus();
      return;
    }
    startSaving(async () => {
      const result = await saveWorldcup(cup?.id ?? null, {
        title: tidy(title), spoiler, ...(original && { seen: original }),
        candidates: slots.flatMap((slot, index) => isBlank(slot) ? [] : [{ ...(slot.id && { id: slot.id }), name: tidy(slot.name), photoId: slot.photoId, number: index + 1 }]),
      }).catch((failure: unknown) => ({ message: connectionError(failure), login: false }));
      if ('message' in result) {
        setError(result.message);
        setNeedLogin(result.login);
        return;
      }
      forget();
      router.replace(userCupPath(result.id));
    });
  }

  const waiting = slots.filter(uploading).length;
  const named = slots.filter(({ name }) => tidy(name)).length;
  const failures = slots.filter(failed).length;

  return <form className="cup-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
    {restored && <p className="cup-restored" role="status">적던 내용을 이어서 보여 주고 있어요. <button type="button" className="text-button" onClick={startOver}><RotateCcw size={15} aria-hidden="true" /> 처음부터 다시</button></p>}
    <fieldset className="cup-fields" disabled={saving}>
      <label className="field">무엇을 뽑을까요?
        <input id="cup-topic" value={title} maxLength={40} placeholder="예: 가장 감동적인 애니메이션은?" autoComplete="off"
          aria-invalid={problem?.at === 'title'} aria-describedby="cup-topic-help"
          onChange={(event) => { setTitle(event.target.value); if (problem?.at === 'title') setProblem(null); }} />
      </label>
      <p id="cup-topic-help" className={problem?.at === 'title' ? 'form-status error' : 'form-help'}>{problem?.at === 'title' ? problem.message : '2~40자로 적어 주세요. 주제에는 스포일러를 쓰지 마세요.'}</p>

      <fieldset className="cup-size">
        <legend>몇 강으로 할까요?</legend>
        {cupSizes.map((size) => <label key={size}><input type="radio" name="size" value={size} checked={slots.length === size} onChange={() => resize(size)} /><span>{size}강</span></label>)}
      </fieldset>

      <p className="form-help">다 채우지 않아도 돼요. 후보가 3개만 있으면 만들 수 있고, 짝이 안 맞으면 하나를 부전승으로 올려요.</p>
      {slots.length === 128 && <p className="form-help">사진은 하루에 100장까지 올릴 수 있어요. 나머지는 월드컵을 먼저 만들고 내일 고치기에서 넣어 주세요.</p>}

      <div className="cup-many">
        <label className="button button-ghost cup-file"><Images size={18} aria-hidden="true" /> 사진 여러 장 고르기
          <input className="sr-only" type="file" accept={accept} multiple onChange={(event) => { addMany([...event.target.files ?? []]); event.target.value = ''; }} />
        </label>
        <p className="form-help">빈 칸에 차례로 들어가요. 사진은 없어도 되고, 없으면 이름 첫 글자가 나와요. 넣은 사진을 누르면 크게 볼 수 있어요.</p>
        {notice && <p className="form-status" role="status">{notice}</p>}
      </div>

      {cup && <p className="form-help">다른 후보로 바꿀 때는 <strong>새 후보로 바꾸기</strong>를 눌러 주세요. 이름만 고치면 전에 받은 선택이 그대로 남아요.</p>}

      <p className="cup-count">{named ? `지금 ${named}개를 적었어요.` : '아직 적은 후보가 없어요.'}</p>
      <ol className="cup-slots">{slots.map((slot, index) => {
        const wrong = problem?.at === index ? problem.message : '';
        const src = photoPath(slot.photoId);
        return <li key={index} className={wrong ? 'wrong' : undefined}>
          {src ? <button type="button" className="cup-slot-picture" aria-label={`${index + 1}번 사진 크게 보기`}
            onClick={() => setZoom({ name: slot.name.trim() || `${index + 1}번`, src })}><CupPicture key={src} name={slot.name} src={src} sizes="84px" /></button>
            : <span className="cup-slot-picture">{slot.name.trim() && <CupPicture name={slot.name} src={null} sizes="84px" />}</span>}
          <div className="cup-slot-body">
            <label className="field">{index + 1}번 이름
              <input id={`cup-name-${index}`} value={slot.name} maxLength={20} placeholder="애니나 캐릭터 이름" autoComplete="off" aria-invalid={Boolean(wrong)} aria-describedby={wrong ? `cup-wrong-${index}` : undefined}
                onChange={(event) => { change(index, { name: event.target.value }); if (wrong) setProblem(null); }} />
            </label>
            {wrong && <p id={`cup-wrong-${index}`} className="form-status error">{wrong}</p>}
            <p className="cup-slot-state" role="status">{uploading(slot) ? '올리는 중' : slot.upload?.error}</p>
            <div className="cup-slot-buttons">
              {failed(slot) && <button id={`cup-retry-${index}`} type="button" className="text-button" onClick={() => send(index, slot.upload!.file)}><RotateCcw size={15} aria-hidden="true" /> <span className="sr-only">{index + 1}번 사진 </span>다시 올리기</button>}
              <label className="text-button cup-file"><ImagePlus size={15} aria-hidden="true" /> <span><span className="sr-only">{index + 1}번 </span>{slot.photoId || slot.upload ? '사진 바꾸기' : '사진 고르기'}</span>
                <input className="sr-only" type="file" accept={accept} onChange={(event) => { const file = event.target.files?.[0]; if (file) send(index, file); event.target.value = ''; }} />
              </label>
              {(slot.photoId || slot.upload) && <button type="button" className="text-button" onClick={() => { removePhoto(index); if (wrong) setProblem(null); }}><X size={15} aria-hidden="true" /> <span><span className="sr-only">{index + 1}번 </span>사진 빼기</span></button>}
              {slot.id && <button type="button" className="text-button" onClick={() => clearSlot(index)}><RotateCcw size={15} aria-hidden="true" /> <span><span className="sr-only">{index + 1}번 </span>새 후보로 바꾸기</span></button>}
            </div>
          </div>
        </li>;
      })}</ol>
      <p className="form-help">사진 창이 안 열리면 크롬이나 사파리에서 열어 주세요.</p>
      {failures > 1 && <button type="button" className="text-button" onClick={() => setSlots((current) => current.map((slot) => failed(slot) ? { ...slot, upload: undefined } : slot))}><X size={15} aria-hidden="true" /> 올리지 못한 사진 {failures}장 모두 빼기</button>}

      <label className="checkbox cup-spoiler-check"><input type="checkbox" checked={spoiler} onChange={(event) => setSpoiler(event.target.checked)} /> 스포일러가 있어요</label>
      <p className="form-help">표시하면 목록에서 사진을 가리고, 시작하기 전에 먼저 알려 줘요.</p>

      <p className="cup-rule">직접 그렸거나 써도 되는 사진만 올려 주세요. 실제 사람의 사진과 야한 사진은 안 돼요.</p>
      <div className="review-actions">
        <button className="button button-primary save-button" type="submit" disabled={waiting > 0}>
          {waiting ? `사진 ${waiting}장을 올리는 중이에요` : saving ? '저장 중…' : cup ? '고치기' : '만들기'}
        </button>
        <Link className="button button-ghost" href={cup ? userCupPath(cup.id) : '/worldcups'} onClick={forget}>취소</Link>
      </div>
    </fieldset>
    <p className="form-status error" role="alert">{error}</p>
    {needLogin && <p className="cup-login"><Link className="subtle-link" href={loginPath(path)}>로그인하고 이어서 하기</Link></p>}
    {zoom && <PhotoZoom {...zoom} onClose={() => setZoom(null)} />}
  </form>;
}
