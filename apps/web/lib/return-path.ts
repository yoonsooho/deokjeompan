export function internalPath(value: unknown, fallback: string) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')
      || /[\\\u0000-\u001f\u007f]/.test(value) || value.length > 500) return fallback;
  // "/.//evil.com"처럼 브라우저가 .과 ..을 정리하면 다른 사이트가 되는 주소도 막는다.
  return new URL(value, 'http://site.invalid').pathname.startsWith('//') ? fallback : value;
}

export function loginPath(next: string, register = false) {
  const params = new URLSearchParams({ next });
  if (register) params.set('mode', 'register');
  return `/login?${params}`;
}

export function reviewPath(slug: string, episode: number | null = null) {
  return `/anime/${encodeURIComponent(slug)}${episode === null ? '' : `/episodes/${episode}`}#review`;
}
