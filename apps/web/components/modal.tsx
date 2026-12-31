'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * 화면 위에 뜨는 창. 모든 창은 이것으로 만든다.
 * 창 밖 누르기, Esc, children이 받는 close로 닫힌다. 닫으면 브라우저가 열기 전에 누른 곳으로 초점을 돌려준다.
 * 열리면 안에서 처음 나오는 버튼에 초점이 간다.
 */
export function Modal({ label, className = '', onClose, children }: {
  label: string; className?: string; onClose: () => void; children: (close: () => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return <dialog ref={dialog} className={`modal ${className}`} aria-label={label} onClose={onClose}
    onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="modal-body">{children(() => dialog.current?.close())}</div>
  </dialog>;
}
