// H5P 플레이어(iframe 안)를 바깥 수강 화면의 색과 글꼴에 맞추는 CSS.
// InteractiveVideoPlayer 의 frameCss 로 넘긴다. Interactive Video 1.27 의 클래스 이름에 기대고 있다.
const FONT_STACK =
  "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

export function playerTheme(fontUrl: string): string {
  return `
@font-face {
  font-family: 'Pretendard Variable';
  font-weight: 45 920;
  font-style: normal;
  font-display: swap;
  src: local('Pretendard Variable'), url('${fontUrl}') format('woff2-variations');
}
html.h5p-iframe body,
html.h5p-iframe .h5p-content,
.h5p-interactive-video,
.h5p-interactive-video button,
.h5p-interactive-video input,
.h5p-interactive-video .h5p-question,
.h5p-joubelui-button {
  font-family: ${FONT_STACK};
}

/* 조작 막대: 검은 바탕, 흰 진행 막대 */
.h5p-interactive-video .h5p-controls,
.h5p-interactive-video .h5p-chooser,
.h5p-interactive-video .h5p-prevent-skipping-message,
.h5p-interactive-video .h5p-bookmark-label,
.h5p-interactive-video .h5p-endscreen-label {
  background: rgba(0, 0, 0, 0.9);
}
.h5p-interactive-video .h5p-slider .ui-slider,
.h5p-interactive-video .h5p-control.h5p-star.h5p-star-bar {
  background: #374151;
}
.h5p-interactive-video .h5p-buffered,
.h5p-interactive-video .h5p-control.h5p-star.h5p-star-bar.h5p-star-bar-buffered {
  background: #6b7280;
}
.h5p-interactive-video .h5p-slider .ui-slider-range {
  background: #fff;
  color: #fff;
}
.h5p-interactive-video [aria-disabled='true'].h5p-slider .ui-slider-range {
  background: #fff;
}
.h5p-interactive-video .h5p-time,
.h5p-interactive-video .h5p-simple-time {
  color: #9ca3af;
}

/* 영상 위의 문항 버튼: 문제는 초록, 정보는 남색 */
.h5p-interactive-video div > .h5p-interaction-button {
  background-color: #1c7e59;
}
.h5p-interactive-video div:hover > .h5p-interaction-button {
  background-color: #166548;
}
.h5p-interactive-video div:active > .h5p-interaction-button {
  background-color: #114934;
}
.h5p-interactive-video div:focus > .h5p-interaction-button {
  border-color: #bad8cd;
}
.h5p-interactive-video .h5p-text-interaction > .h5p-interaction-button {
  background-color: #13223d;
}
.h5p-interactive-video .h5p-text-interaction:hover > .h5p-interaction-button,
.h5p-interactive-video .h5p-text-interaction:active > .h5p-interaction-button {
  background-color: #0b1526;
}
.h5p-interactive-video .h5p-text-interaction:focus > .h5p-interaction-button {
  border-color: #6d7582;
}
.h5p-interactive-video :not([aria-disabled='true']).h5p-seekbar-interaction:hover {
  border-color: #bad8cd;
}
.h5p-interactive-video [aria-disabled='true'].h5p-seekbar-interaction {
  border-color: #6d7582;
}

/* 고른 보기: 파랑 대신 초록 */
.h5p-multichoice .h5p-answer[aria-checked='true']:not(.h5p-wrong):not(.h5p-correct) .h5p-alternative-container {
  border-color: #1c7e59;
  background: #eef6f2;
  color: #13223d;
}
.h5p-multichoice
  .h5p-answer[aria-checked='true']:not(.h5p-wrong):not(.h5p-correct):not([aria-disabled='true']):hover
  .h5p-alternative-container {
  background-color: #e2f0ea;
}

/* 문항 안의 버튼 */
.h5p-joubelui-button,
.h5p-interactive-video-endscreen-submit-button {
  border-radius: 8px;
  background: #1c7e59;
  font-weight: 600;
}
.h5p-joubelui-button:hover,
.h5p-joubelui-button:focus,
.h5p-interactive-video-endscreen-submit-button:hover,
.h5p-interactive-video-endscreen-submit-button:focus {
  background: #166548;
}
.h5p-joubelui-button:active,
.h5p-interactive-video-endscreen-submit-button:active {
  background: #114934;
  box-shadow: inset 0 4px 0 #0c3626;
}
`;
}
