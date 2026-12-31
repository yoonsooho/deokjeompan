'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Modal } from './modal';

interface Question {
  title: string;
  body: string;
  ok: string;
  /** null이면 알리기만 하는 창이라 취소가 없다. */
  cancel: string | null;
  answer: (agreed: boolean) => void;
}

let show: ((question: Question) => void) | null = null;

/** 물어보고 답을 기다린다. 취소하거나 창을 닫으면 false. ok에는 누르면 일어날 일을 적는다. */
export const ask = (title: string, { body = '', ok, cancel = '취소' }: { body?: string; ok: string; cancel?: string | null }) =>
  new Promise<boolean>((answer) => show ? show({ title, body, ok, cancel, answer }) : answer(false));

/** 알려 주기만 한다. */
export const tell = (message: string) => ask(message, { ok: '확인', cancel: null });

/** ask와 tell이 쓰는 창. app/layout.tsx에 한 번만 둔다. */
export function ConfirmHost() {
  const [question, setQuestion] = useState<Question | null>(null);
  const agreed = useRef(false);
  const current = useRef<Question | null>(null);
  const path = usePathname();

  function finish(answer: boolean) {
    current.current?.answer(answer);
    current.current = null;
    setQuestion(null);
  }

  useEffect(() => {
    show = (next) => {
      current.current?.answer(false);
      current.current = next;
      agreed.current = false;
      setQuestion(next);
    };
    return () => { show = null; };
  }, []);

  // 뒤로 가기로 화면이 바뀌면 전 화면의 질문은 취소한다.
  useEffect(() => () => finish(false), [path]);

  if (!question) return null;
  const { title, body, ok, cancel } = question;
  return <Modal label={title} className="confirm" onClose={() => finish(agreed.current)}>{(close) => <>
    <p className="confirm-title">{title}</p>
    {body && <p className="confirm-text">{body}</p>}
    <div className="confirm-buttons">
      {cancel && <button type="button" className="button button-ghost" onClick={close}>{cancel}</button>}
      <button type="button" className="button button-primary" onClick={() => { agreed.current = true; close(); }}>{ok}</button>
    </div>
  </>}</Modal>;
}
