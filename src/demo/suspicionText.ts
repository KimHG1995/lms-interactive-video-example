// 자동 조작 의심 기록을 화면에 적을 말로 바꾼다.
import type { Suspicion } from '../player/types.ts';
import { clock } from './format.ts';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
const target = (name: string | undefined) => (name ? ` (${name})` : '');

export function describeSuspicion(suspicion: Suspicion): string {
  switch (suspicion.kind) {
    case 'webdriver':
      return '브라우저가 자동화 도구로 조종되는 중이라고 밝힘';
    case 'scripted':
      return `${clock(suspicion.at)} 에 스크립트가 만든 클릭${target(suspicion.target)}`;
    case 'pathless':
      return `${clock(suspicion.at)} 에 마우스가 오는 경로 없이 누른 클릭${target(suspicion.target)}`;
    case 'fast-answer':
      return `${clock(suspicion.at)} 의 문제를 보인 지 ${seconds(suspicion.value ?? 0)} 만에 채점`;
    case 'regular-answers':
      return `문제마다 푸는 시간이 거의 같음 (차이 ${seconds(suspicion.value ?? 0)} 이내)`;
  }
}
