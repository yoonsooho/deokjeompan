/** 첫 화면 배경: 구름이 흐르는 하늘과 언덕 */
export function Scenery() {
  return <div className="scenery" aria-hidden="true">
    <span className="sun" />
    <span className="cloud cloud-a" /><span className="cloud cloud-b" /><span className="cloud cloud-c" />
    <svg className="hills" viewBox="0 0 1440 300" preserveAspectRatio="none">
      <path d="M0 150Q180 20 400 130T800 110t400-20 240 60v150H0Z" fill="#9be8d8" />
      <path d="M0 210Q220 90 480 190t460-10 500 0v120H0Z" fill="#5fd6a0" />
      <path d="M0 252Q360 205 720 244t720-6v62H0Z" fill="#35bd72" />
      <path d="M0 252Q360 205 720 244t720-6v14q-360-32-720 6T0 266Z" fill="#8ff0a4" />
    </svg>
  </div>;
}
