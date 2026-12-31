'use client';

import { ArrowUp, ImageDown, Palette, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ShareLetter } from '../app/quiz/share-letter';
import { defaultTiers, itemLabel, maxTierName, maxTiers, minTiers, place, placedCount, readTiers, tierColors, tierLink, tierName, type Tier } from '../lib/tier';
import { josa } from '../lib/worldcup';
import { ask } from './confirm';
import type { CupEntry } from './cup-game';
import { CupPicture } from './cup-picture';
import { TierPicture } from './tier-picture';

const Face = ({ entry, label }: { entry: CupEntry; label: string }) => <>
  <span className="tier-image"><CupPicture name={label} src={entry.image} sizes="90px" /></span>
  {entry.name && <span className="tier-item-name">{entry.name}</span>}
</>;

function Rows({ tiers, children, onDropAt }: { tiers: Tier[]; children: (id: string) => ReactNode; onDropAt?: (event: DragEvent, index: number) => void }) {
  return <ol className="tier-rows">{tiers.map((tier, index) => <li key={index} className="tier-row"
    onDragOver={onDropAt && ((event) => event.preventDefault())} onDrop={onDropAt && ((event) => onDropAt(event, index))}>
    <h3 className={Array.from(tierName(tier, index)).length > 2 ? 'long' : undefined} style={{ background: tierColors[tier.color].value }}>{tierName(tier, index)}</h3>
    <ul className="tier-items">{tier.items.map(children)}</ul>
  </li>)}</ol>;
}

/** 줄에 나눠 담는 티어표. 회원이 만든 것과 덕점판이 만든 것이 함께 쓴다. 이 탭에만 기억한다. children은 맨 아래의 고치기, 지우기, 신고다. */
export function TierBoard({ id: tierId, title, maker, entries, spoiler, hidden = false, friend, children }: {
  id: string; title: string; maker: string; entries: CupEntry[]; spoiler: boolean; hidden?: boolean; friend: Tier[] | null; children?: ReactNode;
}) {
  const [open, setOpen] = useState(!spoiler);
  const [making, setMaking] = useState(!friend);
  const [tiers, setTiers] = useState<Tier[]>(() => friend ? friend.map((tier) => ({ ...tier, items: [] })) : defaultTiers());
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [picture, setPicture] = useState(false);
  const [message, setMessage] = useState('');
  const [resumed, setResumed] = useState(false);
  const [mouse, setMouse] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  /** 줄을 누른 곳. 두 번 누르면 창 뒤에 있던 것이 골라지므로, 바로 같은 자리를 누른 것은 받지 않는다. */
  const lastTap = useRef({ time: -Infinity, x: 0, y: 0 });
  const pool = useRef<HTMLUListElement>(null);

  const storageKey = `cutlog:tier:${tierId}`;
  const byId = new Map(entries.map((entry, index) => [entry.id, { entry, label: itemLabel(entry.name, index) }]));
  const placed = new Set(tiers.flatMap(({ items }) => items));
  const waiting = entries.filter(({ id }) => !placed.has(id));
  const pickedAt = tiers.findIndex(({ items }) => picked !== null && items.includes(picked));

  useEffect(() => {
    // 휴대폰에서는 끌기가 화면 넘기기와 부딪혀서 마우스가 있을 때만 켠다.
    setMouse(matchMedia('(hover: hover) and (pointer: fine)').matches);
    try {
      const saved = readTiers(sessionStorage.getItem(storageKey), entries.map(({ id }) => id));
      // 구경만 한 탭에도 빈 줄이 남아 있다. 넣은 것이 없으면 친구의 줄로 시작한다.
      if (saved && (!friend || placedCount(saved))) {
        setTiers(saved);
        if (friend) setResumed(true);
      }
    } catch {
      // 저장 공간을 막은 브라우저에서는 기억하지 않을 뿐 그대로 만들 수 있다.
    }
    setReady(true);
    // 처음 열 때 한 번만 되살린다.
  }, []);

  useEffect(() => {
    if (!ready || !making) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(tiers));
    } catch {
      // 위와 같다.
    }
  }, [ready, making, tiers, storageKey]);

  function put(id: string, to: number | null) {
    setTiers((current) => place(current, id, to));
    setPicked(null);
    setMessage('');
  }

  function choose(id: string, byKeyboard: boolean) {
    setPicked(picked === id ? null : id);
    // 키보드로 고르면 줄 고르기로 바로 간다.
    if (byKeyboard && picked !== id) requestAnimationFrame(() => picker.current?.querySelector('button')?.focus());
  }

  function putPicked(to: number | null) {
    if (picked === null) return;
    put(picked, to);
    // 누른 버튼이 사라지므로 다음에 넣을 후보로 옮긴다.
    requestAnimationFrame(() => pool.current?.querySelector<HTMLElement>('[role=button]')?.focus({ preventScroll: true }));
  }

  function drop(event: DragEvent, to: number | null) {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain');
    if (byId.has(id)) put(id, to);
  }

  const change = (at: number, next: Partial<Tier>) => setTiers(tiers.map((tier, index) => index === at ? { ...tier, ...next } : tier));

  const item = (id: string) => {
    const { entry, label } = byId.get(id)!;
    return <li key={id} draggable={mouse} onDragStart={(event) => { event.dataTransfer.setData('text/plain', id); setPicked(null); }}>
      {/* 파이어폭스는 button을 끌지 못한다. */}
      <div role="button" tabIndex={0} className="tier-item" aria-pressed={picked === id} aria-label={label} onClick={({ timeStamp, clientX, clientY }) => {
          const { time, x, y } = lastTap.current;
          if (timeStamp - time < 500 && Math.hypot(clientX - x, clientY - y) < 30) return;
          choose(id, false);
        }}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(id, true); } }}><Face entry={entry} label={label} /></div>
    </li>;
  };

  const friendRows = friend && <Rows tiers={friend}>{(id) => <li key={id} className="tier-item"><Face {...byId.get(id)!} /></li>}</Rows>;

  const heading = <>
    <nav className="breadcrumbs" aria-label="현재 위치"><Link href="/tiers">티어표 목록</Link></nav>
    <h1>{title}</h1>
    <p className="tier-maker">{maker}</p>
    {hidden && <p className="cup-hidden">관리자가 확인하고 가린 티어표예요. 그림으로 만들거나 친구에게 보낼 수 없어요.</p>}
  </>;

  if (!open) return <>{heading}
    <p className="cup-spoiler"><strong>스포일러가 있어요.</strong> 아직 작품을 다 보지 않았다면 조심하세요.</p>
    <button type="button" className="button button-primary" onClick={() => setOpen(true)}>그래도 보기</button>
    {children}
  </>;

  if (!making) return <>{heading}
    <h2>친구가 만든 티어표예요</h2>
    {friendRows}
    <button type="button" className="button button-primary tier-start" onClick={() => setMaking(true)}>나도 해 보기</button>
    {children}
  </>;

  return <>{heading}
    <p className="tier-help">하나를 누르고, 넣을 줄을 누르세요. 위에 있을수록 좋은 줄이에요.{mouse && ' 마우스로 끌어다 놓아도 돼요.'}</p>
    {resumed && <p className="tier-resumed" role="status">전에 넣던 것을 이어서 보여 줘요.</p>}
    {friend && <details className="tier-friend"><summary>친구 티어표 보기</summary>{friendRows}</details>}
    <Rows tiers={tiers} onDropAt={drop}>{item}</Rows>

    <button type="button" className="text-button" aria-expanded={changing} onClick={() => setChanging(!changing)}><Palette size={16} aria-hidden="true" /> 줄 이름과 색 바꾸기</button>
    {changing && <section className="tier-settings" aria-label="줄 바꾸기">
      <ol>{tiers.map((tier, index) => <li key={index}>
        <input aria-label={`${index + 1}번 줄 이름`} value={tier.name} maxLength={maxTierName} placeholder="예: 인생작" autoComplete="off" onChange={(event) => change(index, { name: event.target.value })} />
        <select aria-label={`${index + 1}번 줄 색`} value={tier.color} style={{ background: tierColors[tier.color].value }} onChange={(event) => change(index, { color: Number(event.target.value) })}>
          {tierColors.map(({ name }, color) => <option key={name} value={color}>{name}</option>)}
        </select>
        <button type="button" aria-label={`${index + 1}번 줄 위로`} disabled={index === 0} onClick={() => setTiers(tiers.with(index - 1, tier).with(index, tiers[index - 1]))}><ArrowUp size={18} aria-hidden="true" /></button>
        <button type="button" aria-label={`${index + 1}번 줄 빼기`} disabled={tiers.length <= minTiers} onClick={() => setTiers(tiers.filter((_, at) => at !== index))}><Trash2 size={18} aria-hidden="true" /></button>
      </li>)}</ol>
      <div className="tier-settings-buttons">
        {tiers.length < maxTiers && <button type="button" className="text-button" onClick={() => setTiers([...tiers, { name: '', color: tiers.length % tierColors.length, items: [] }])}><Plus size={16} aria-hidden="true" /> 줄 더하기</button>}
        <button type="button" className="text-button" onClick={() => setTiers(defaultTiers().map((tier, index) => ({ ...tier, items: tiers[index]?.items ?? [] })))}><RotateCcw size={15} aria-hidden="true" /> S·A·B·C·D로 되돌리기</button>
      </div>
      <p className="form-help">줄은 {minTiers}개부터 {maxTiers}개까지예요. 줄을 빼면 거기 있던 것은 아래로 돌아가요.</p>
    </section>}

    <section className="tier-pool" aria-labelledby="tier-pool-title" onDragOver={(event) => event.preventDefault()} onDrop={(event) => drop(event, null)}>
      <h2 id="tier-pool-title">{waiting.length ? `아직 안 넣었어요 (${waiting.length})` : '모두 넣었어요!'}</h2>
      <ul ref={pool} className="tier-items">{waiting.map(({ id }) => item(id))}</ul>
    </section>

    {!hidden && <div className="tier-finish">
      <button type="button" className="button button-primary" onClick={() => placed.size ? setPicture(true) : setMessage('하나 이상 넣어 주세요.')}><ImageDown size={19} aria-hidden="true" /> 티어표 그림 만들기</button>
      <p className="form-status error" role="alert">{message}</p>
      <ShareLetter key={tierLink(tierId, tiers)} button="친구에게 보내기" label="친구에게 보낼 글" path={tierLink(tierId, tiers)}
        text={placedCount(tiers) ? `[${title}] 나는 이렇게 놓았어요. 당신이라면요?` : `[${title}] 같이 해 봐요!`} />
      <p className="form-help">내가 넣은 것은 저장되지 않아요. 그림이나 링크로 남겨 두세요.</p>
    </div>}
    {placed.size > 0 && <button type="button" className="text-button" onClick={async () => {
      if (!await ask('넣은 것을 모두 뺄까요?', { ok: '모두 빼기' })) return;
      setTiers(tiers.map((tier) => ({ ...tier, items: [] })));
      setPicked(null);
    }}><RotateCcw size={15} aria-hidden="true" /> 처음부터 다시</button>}
    {children}

    {picked !== null && <div ref={picker} className="tier-picker" role="group" aria-label="넣을 줄 고르기"
      onClickCapture={({ timeStamp, clientX, clientY }) => { lastTap.current = { time: timeStamp, x: clientX, y: clientY }; }}>
      <p>{josa(byId.get(picked)!.label, '을', '를')} 어디에 넣을까요?</p>
      <div>
        {tiers.map((tier, index) => <button key={index} type="button" aria-current={index === pickedAt || undefined} style={{ background: tierColors[tier.color].value }} onClick={() => putPicked(index)}>{tierName(tier, index)}</button>)}
        {pickedAt >= 0 && <button type="button" onClick={() => putPicked(null)}>빼기</button>}
        <button type="button" aria-label="고르기 취소" onClick={() => setPicked(null)}><X size={20} aria-hidden="true" /></button>
      </div>
    </div>}
    {picture && <TierPicture title={title} tiers={tiers} entries={entries} spoiler={spoiler} onClose={() => setPicture(false)} />}
  </>;
}
