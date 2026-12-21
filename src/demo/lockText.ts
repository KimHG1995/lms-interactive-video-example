// 의심 누적 잠금의 경과를 화면에 적을 말로 바꾼다.
import type { PlayerPolicy } from '../player/policy.ts';
import type { LockEvent } from '../player/types.ts';
import { clock } from './format.ts';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;

export function describeLock(event: LockEvent): string {
  switch (event.kind) {
    case 'locked':
      return `${clock(event.at)} 에 의심 ${event.strikes}회가 쌓여 잠금`;
    case 'released':
      return event.by === 'identity'
        ? `${clock(event.at)} 의 잠금을 본인 확인으로 ${seconds(event.took)} 만에 풂`
        : `${clock(event.at)} 의 잠금을 운영자가 풀어 줌`;
    case 'failed':
      return `${clock(event.at)} 의 잠금에서 본인 확인 실패${event.code ? ` (${event.code})` : ''}`;
  }
}

/** 잠근 횟수와 결과를 한 줄로. 예: 잠금 2회, 해제 1회, 확인 실패 1회. 마지막: ... */
export function summarizeLocks(events: readonly LockEvent[]): string {
  const last = events.at(-1);
  if (!last) return '없음';
  const count = (kind: LockEvent['kind']) => events.filter((event) => event.kind === kind).length;
  return `잠금 ${count('locked')}회, 해제 ${count('released')}회, 확인 실패 ${count('failed')}회. 마지막: ${describeLock(last)}`;
}

/**
 * 사람 확인을 켜 두었는데 1회에 잠그도록 하면, 첫 의심이 곧 잠금이라 사람 확인이 뜰 차례가 없다.
 * 그 조합일 때만 알릴 말을 주고, 아니면 null.
 */
export function lockBeforeChallengeNote(
  policy: Pick<PlayerPolicy, 'challengeSuspicious' | 'lockAfter'>,
): string | null {
  if (!policy.challengeSuspicious || policy.lockAfter !== 1) return null;
  return '1회에 잠그면 첫 의심에서 바로 잠기므로 사람 확인(Turnstile)은 뜨지 않습니다. 사람 확인도 보려면 3회 이상으로 두거나 잠금을 끄세요.';
}
