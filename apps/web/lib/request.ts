/**
 * 우리 사이트의 화면에서 보낸 요청인지. 서버 액션이 아닌 주소(route.ts)는 다른 사이트가 보낸 요청을 저절로 막지 못한다.
 * 프록시 뒤에서는 원래 주소가 x-forwarded-host에 들어온다.
 */
export function fromOurSite(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  return Boolean(origin) && URL.canParse(origin!) && new URL(origin!).host === host;
}

/** 보낸 크기가 정해져 있고 maxSize를 넘지 않는지. 본문을 읽기 전에 확인한다. */
export function fitsIn(request: Request, maxSize: number) {
  return Number(request.headers.get('content-length') ?? NaN) <= maxSize;
}
