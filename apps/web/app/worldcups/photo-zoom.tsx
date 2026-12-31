'use client';

import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

/** 올린 사진을 크게 보는 창. 닫기 버튼, 창 밖 누르기, Esc로 닫는다. */
export function PhotoZoom({ name, src, onClose }: { name: string; src: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // 닫으면 브라우저가 누른 사진으로 초점을 돌려준다.
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} className="photo-zoom" aria-label={`${name} 크게 보기`} onClose={onClose}
    onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div>
      {/* 회원 사진은 가려지면 바로 안 보여야 해서 Next.js의 그림 저장을 쓰지 않는다. */}
      <img src={src} alt={`${name} 사진`} />
      <button type="button" className="button button-primary" autoFocus onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /> 닫기</button>
    </div>
  </dialog>;
}
