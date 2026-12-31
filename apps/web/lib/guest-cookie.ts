/** 가입하지 않은 사람의 월드컵 1등을 한 번만 세려고 브라우저마다 주는 무작위 번호 */
export const guestCookie = 'cutlog_guest';

export const isGuestId = (value: string | undefined): value is string => value !== undefined && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);

/** 화면의 스크립트가 읽을 수 없게 하고 1년 동안 둔다. */
export const guestCookieOptions = () => ({
  httpOnly: true, sameSite: 'lax' as const, secure: process.env.SITE_URL?.startsWith('https://') ?? false, path: '/', maxAge: 365 * 24 * 60 * 60,
});
