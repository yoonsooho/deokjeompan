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
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return <dialog ref={dialog} className={`modal ${className}`} aria-label={label} onClose={onClose}
    onClickCapture={(event) => {
      // 여는 버튼을 두 번 누르면 두 번째가 창에 닿는다. 보기도 전에 지워지거나 닫히지 않게 잠깐 받지 않는다. detail이 0이면 키보드로 누른 것이다.
      if (event.detail > 0 && performance.now() - openedAt.current < 500) event.stopPropagation();
    }}
    onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="modal-body">{children(() => dialog.current?.close())}</div>
  </dialog>;
}
