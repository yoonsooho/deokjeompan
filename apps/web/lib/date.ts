const format = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

/** 서버 시간대와 상관없이 한국 시간으로 보여준다. */
export function koreanTime(value: string) {
  return format.format(new Date(value));
}
