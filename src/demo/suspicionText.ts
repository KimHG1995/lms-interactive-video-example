// 자동 조작 의심 기록을 화면에 적을 말로 바꾼다.
import type { Suspicion } from '../player/types.ts';
import { clock } from './format.ts';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
const letters = (count: number | undefined) => `${count ?? 0}자`;
const millis = (ms: number | undefined) => `${Math.round(ms ?? 0)}ms`;
const target = (name: string | undefined) => (name ? ` (${name})` : '');

export function describeSuspicion(suspicion: Suspicion): string {
  switch (suspicion.kind) {
    case 'webdriver':
      return '브라우저가 자동화 도구로 조종되는 중이라고 밝힘';
    case 'headless':
      return '브라우저가 화면 없이 도는 중이라고 밝힘';
    case 'software-gpu':
      return '그래픽을 소프트웨어로 그리는 브라우저 (화면 없는 서버, 가상 PC 에서 흔함)';
    case 'scripted':
      return `${clock(suspicion.at)} 에 스크립트가 만든 클릭${target(suspicion.target)}`;
    case 'pathless':
      return `${clock(suspicion.at)} 에 마우스가 오는 경로 없이 누른 클릭${target(suspicion.target)}`;
    case 'robotic':
      return `${clock(suspicion.at)} 에 똑같은 걸음의 곧은 경로로 와서 누른 클릭${target(suspicion.target)}`;
    case 'no-input-play':
      return `${clock(suspicion.at)} 에 사용자 입력 없이 재생이 시작됨`;
    case 'no-input-answer':
      return `${clock(suspicion.at)} 의 문제가 사용자 입력 없이 채점됨`;
    case 'fast-answer':
      return `${clock(suspicion.at)} 의 문제를 보인 지 ${seconds(suspicion.value ?? 0)} 만에 채점`;
    case 'regular-answers':
      return `문제마다 푸는 시간이 거의 같음 (차이 ${seconds(suspicion.value ?? 0)} 이내)`;
    case 'silent-text':
      return `${clock(suspicion.at)} 에 빈칸의 글이 입력 없이 바뀜 (${letters(suspicion.value)})`;
    case 'scripted-text':
      return `${clock(suspicion.at)} 에 스크립트가 만든 입력으로 빈칸이 채워짐 (${letters(suspicion.value)})`;
    case 'inserted-text':
      return `${clock(suspicion.at)} 에 키를 누르지 않고 빈칸에 ${letters(suspicion.value)}가 한 번에 들어옴`;
    case 'uncomposed-hangul':
      return `${clock(suspicion.at)} 에 한글이 조합 과정 없이 빈칸에 들어옴`;
    case 'pasted-text':
      return `${clock(suspicion.at)} 에 빈칸에 붙여 넣음 (${letters(suspicion.value)})`;
    case 'fast-keys':
      return `${clock(suspicion.at)} 에 사람 손보다 빠르게 키가 이어짐 (간격 ${millis(suspicion.value)} 이내)`;
    case 'regular-keys':
      return `${clock(suspicion.at)} 에 키 간격이 거의 같음 (차이 ${millis(suspicion.value)} 이내)`;
  }
}
