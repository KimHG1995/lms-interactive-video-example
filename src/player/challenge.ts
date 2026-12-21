// 의심스러운 클릭이 잡혔을 때 띄우는 사람 확인(캡차)의 단계를 따진다 (정책의 challengeSuspicious).
// 화면과 위젯은 challengeOverlay.ts 가 맡고, 여기서는 지금 어느 단계이고 어떤 신호를 받아도 되는지만 본다.
// 위젯의 콜백은 늦게 오거나 두 번 올 수 있어서, 단계에 맞지 않는 신호는 무시한다.
import type { ClickSuspicion, SuspicionKind } from './suspicion.ts';

/** 위젯을 띄울 때 넘기는 용도 이름. 서버는 검증 결과의 action 이 이 값인지 본다. */
export const CHALLENGE_ACTION = 'suspicious-click';

/** 사람 확인을 띄우는 의심. 이벤트만 찍히고 사람 손의 마우스 움직임이 없는 클릭이다. */
export type ChallengeCause = ClickSuspicion;

/**
 * idle       띄우지 않음
 * checking   위젯을 띄우고 토큰을 기다림
 * verifying  토큰을 받아 서버에 검증을 맡김
 * failed     확인하지 못함. 다시 시도할 때까지 잠근 채로 둔다
 */
export type ChallengePhase = 'idle' | 'checking' | 'verifying' | 'failed';

/**
 * unavailable  확인 도구(스크립트)를 불러오지 못함
 * unsupported  브라우저가 지원하지 않음
 * widget       위젯이 실패를 알림 (사람으로 확인하지 못했거나 네트워크 오류)
 * rejected     서버가 토큰을 받아들이지 않음
 * unverified   서버에 검증을 요청하지 못함
 */
export type ChallengeFailure = 'unavailable' | 'unsupported' | 'widget' | 'rejected' | 'unverified';

/** 이 의심이 사람 확인을 띄울 것이면 그 까닭을, 아니면 null 을 돌려준다. */
export function challengeCause(kind: SuspicionKind): ChallengeCause | null {
  return kind === 'scripted' || kind === 'pathless' || kind === 'robotic' ? kind : null;
}

export function createChallengeGate() {
  let phase: ChallengePhase = 'idle';
  let cause: ChallengeCause | null = null;
  let openedAt = 0;

  const close = () => {
    phase = 'idle';
    cause = null;
  };

  return {
    get phase(): ChallengePhase {
      return phase;
    },
    /** 플레이어를 잠가 둘 때인지 */
    get locked(): boolean {
      return phase !== 'idle';
    },
    get cause(): ChallengeCause | null {
      return cause;
    },
    /** 의심스러운 클릭이 옴. 새로 확인을 띄워야 하면 true. 이미 띄워 둔 동안에는 false */
    open(next: ChallengeCause, now: number): boolean {
      if (phase !== 'idle') return false;
      phase = 'checking';
      cause = next;
      openedAt = now;
      return true;
    },
    /** 위젯이 토큰을 냄 */
    solved(): boolean {
      if (phase !== 'checking') return false;
      phase = 'verifying';
      return true;
    },
    /** 검증까지 통과함. 처음 띄운 때부터 걸린 시간(ms)을 돌려준다. */
    pass(now: number): number | null {
      if (phase !== 'verifying') return null;
      close();
      return now - openedAt;
    },
    /** 위젯이나 검증이 실패함 */
    fail(): boolean {
      if (phase !== 'checking' && phase !== 'verifying') return false;
      phase = 'failed';
      return true;
    },
    /** 실패한 뒤 다시 확인함 */
    retry(): boolean {
      if (phase !== 'failed') return false;
      phase = 'checking';
      return true;
    },
    /** 확인을 거두고 잠금을 품 (정책을 껐을 때). 띄워 둔 것이 있었으면 true */
    release(): boolean {
      if (phase === 'idle') return false;
      close();
      return true;
    },
  };
}

export type ChallengeGate = ReturnType<typeof createChallengeGate>;
