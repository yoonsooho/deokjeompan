import { NextResponse, type NextRequest } from 'next/server';

/** 글자가 깨진 주소(/anime/%E0%A4%A)는 Next.js가 500으로 답한다. 화면을 찾기 전에 "페이지를 찾을 수 없어요"로 보낸다. */
export function proxy(request: NextRequest) {
  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return NextResponse.rewrite(new URL('/not-found', request.url));
  }
}

// 주소에 [slug] 같은 자리가 있는 화면에만 건다. 여기를 지나는 요청은 본문이 10MB에서 잘리므로 /admin(백업 되살리기)은 넣지 않는다.
export const config = { matcher: ['/anime/:path*', '/users/:path*', '/board/:path*', '/worldcups/:path*', '/worldcup-photos/:id'] };
