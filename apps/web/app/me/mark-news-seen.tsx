'use client';

import { useEffect } from 'react';
import { markNewsSeen } from '../board/actions';

/** 새 소식을 화면에 보여준 뒤에 본 것으로 표시한다. 다음 화면부터 메뉴의 숫자가 사라진다. */
export function MarkNewsSeen() {
  useEffect(() => { void markNewsSeen(); }, []);
  return null;
}
