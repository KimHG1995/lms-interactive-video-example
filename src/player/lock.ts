// 의심이 쌓이면 수강을 잠근다 (정책의 lockAfter). 사람 확인(캡차)은 브라우저가 멀쩡한지만 보므로
// 사람이 쓰던 브라우저를 조종하는 에이전트는 통과한다. 그래서 통과 여부와 상관없이 의심을 세어 두었다가,
// 정한 횟수에 닿으면 잠그고 "지금 앉아 있는 사람이 본인인지"를 묻는다 (패스키, 휴대폰 본인 인증).
// 화면과 잠금은 lockOverlay.ts 가 맡고, 여기서는 횟수와 단계만 따진다.
//
// 이 횟수는 페이지 안에만 있어서 새로 고치면 0 이 된다. 실제 서비스에서는 서버가 수강생별로 세고,
// 잠긴 동안에는 진도와 답안을 받지 않아야 한다 (README 의 "서버가 맡을 일").
import { type SuspicionKind, countsAsStrike } from './suspicion.ts';

/**
 * idle        잠그지 않음
 * locked      잠금. 본인 확인을 기다림
 * confirming  본인 확인을 하는 중
 */
export type LockPhase = 'idle' | 'locked' | 'confirming';

export function createStrikeLedger() {
  /** 잠그는 횟수. 0 이면 끔 */
  let limit = 0;
  let strikes = 0;
  let phase: LockPhase = 'idle';

  const clear = () => {
    phase = 'idle';
    strikes = 0;
  };

  return {
    get phase(): LockPhase {
      return phase;
    },
    get locked(): boolean {
      return phase !== 'idle';
    },
    /** 지난 잠금 뒤로 센 의심의 수 */
    get strikes(): number {
      return strikes;
    },
    /** 잠그는 횟수를 바꾼다. 0 이면 끄고 세던 것을 지운다. 이 때문에 잠금이 풀렸으면 true */
    setLimit(next: number): boolean {
      limit = next;
      if (next > 0) return false;
      const released = phase !== 'idle';
      clear();
      return released;
    },
    /** 의심이 옴. 이번에 새로 잠겼으면 true */
    strike(kind: SuspicionKind): boolean {
      if (limit <= 0 || phase !== 'idle' || !countsAsStrike(kind)) return false;
      strikes += 1;
      if (strikes < limit) return false;
      phase = 'locked';
      return true;
    },
    /** 본인 확인을 시작함. 이미 하는 중이거나 잠겨 있지 않으면 false */
    confirm(): boolean {
      if (phase !== 'locked') return false;
      phase = 'confirming';
      return true;
    },
    /** 본인 확인을 통과함. 풀고 처음부터 다시 센다. */
    confirmed(): boolean {
      if (phase !== 'confirming') return false;
      clear();
      return true;
    },
    /** 본인 확인에 실패함. 잠근 채로 둔다. */
    rejected(): boolean {
      if (phase !== 'confirming') return false;
      phase = 'locked';
      return true;
    },
    /** 운영자가 풀어 줌. 잠겨 있었으면 true */
    release(): boolean {
      if (phase === 'idle') return false;
      clear();
      return true;
    },
  };
}

export type StrikeLedger = ReturnType<typeof createStrikeLedger>;
