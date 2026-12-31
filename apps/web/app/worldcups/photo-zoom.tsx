'use client';

import { X } from 'lucide-react';
import { Modal } from '../../components/modal';

/** 올린 사진을 크게 보는 창 */
export function PhotoZoom({ name, src, onClose }: { name: string; src: string; onClose: () => void }) {
  return <Modal label={`${name} 크게 보기`} className="photo-zoom" onClose={onClose}>{(close) => <>
    {/* 회원 사진은 가려지면 바로 안 보여야 해서 Next.js의 그림 저장을 쓰지 않는다. */}
    <img src={src} alt={`${name} 사진`} />
    <button type="button" className="button button-primary" onClick={close}><X size={18} aria-hidden="true" /> 닫기</button>
  </>}</Modal>;
}
