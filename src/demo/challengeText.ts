// 사람 확인(캡차)의 경과를 화면에 적을 말로 바꾼다.
import type { ChallengeCause, ChallengeEvent, ChallengeFailure } from '../player/types.ts';
import { clock } from './format.ts';

const CAUSES: Record<ChallengeCause, string> = {
  scripted: '스크립트가 만든 클릭',
  pathless: '경로 없이 누른 클릭',
  robotic: '기계적인 경로로 누른 클릭',
};

const FAILURES: Record<ChallengeFailure, string> = {
  unavailable: '확인 도구를 불러오지 못함',
  unsupported: '지원하지 않는 브라우저',
  widget: '위젯이 사람으로 확인하지 못함',
  rejected: '서버가 확인 결과를 거절함',
  unverified: '서버에 검증을 요청하지 못함',
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;

export function describeChallenge(event: ChallengeEvent): string {
  switch (event.kind) {
    case 'opened':
      return `${clock(event.at)} 에 ${CAUSES[event.cause]}으로 사람 확인을 띄움`;
    case 'passed':
      return `${clock(event.at)} 의 사람 확인을 ${seconds(event.took)} 만에 통과 (서버 검증 ${event.verified ? '완료' : '없음'})`;
    case 'failed':
      return `${clock(event.at)} 의 사람 확인 실패: ${FAILURES[event.reason]}${event.code ? ` (${event.code})` : ''}`;
  }
}

/** 띄운 횟수와 결과를 한 줄로. 예: 띄움 2회, 통과 1회, 실패 1회. 마지막: ... */
export function summarizeChallenges(events: readonly ChallengeEvent[]): string {
  const last = events.at(-1);
  if (!last) return '없음';
  const count = (kind: ChallengeEvent['kind']) => events.filter((event) => event.kind === kind).length;
  return `띄움 ${count('opened')}회, 통과 ${count('passed')}회, 실패 ${count('failed')}회. 마지막: ${describeChallenge(last)}`;
}
