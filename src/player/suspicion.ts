// 사람이 직접 조작한 것이 아닐 수 있는 입력을 가려낸다. 막지는 않고 기록할 거리만 낸다.
// 어림짐작이다. 보조 기기(음성 제어, 스위치 제어)가 걸릴 수 있고, 사람처럼 경로를 만들어 움직이는
// 자동 조작은 걸리지 않는다. 판정이 아니라 서버에서 다른 기록과 함께 볼 참고 자료로 쓴다.

/**
 * webdriver        브라우저가 자동화 도구로 조종되고 있다고 스스로 밝힘 (navigator.webdriver)
 * scripted         스크립트가 만든 클릭 (isTrusted 가 false). 예: element.click()
 * pathless         마우스가 오는 경로 없이 한 번에 건너뛰어 와서 누른 클릭. 원격 조종 도구가 좌표로 누를 때 생긴다
 * fast-answer      문제가 보이고 읽을 틈도 없이 채점함
 * regular-answers  여러 문제를 거의 똑같은 시간에 풂
 */
export type SuspicionKind = 'webdriver' | 'scripted' | 'pathless' | 'fast-answer' | 'regular-answers';

export interface PointerPoint {
  /** 화면(모니터) 기준 좌표. 페이지를 스크롤해도 포인터가 그대로면 값이 같다. */
  x: number;
  y: number;
}

export interface ClickSample extends PointerPoint {
  /** 사용자 입력에서 나온 이벤트인지 (event.isTrusted) */
  trusted: boolean;
  /** 'mouse', 'touch', 'pen'. 키보드로 누른 클릭은 빈 문자열이다. */
  pointerType: string;
  /** 연속 클릭 횟수. 키보드로 누른 클릭은 0 이다. */
  detail: number;
}

export interface SuspicionOptions {
  /** 이만큼(px) 넘게 한 번에 옮겨 오면 건너뛴 것으로 본다. */
  jump?: number;
  /** 사용자 입력 뒤 이 시간(ms) 안에 난 스크립트 클릭은 플레이어가 그 입력을 처리하며 낸 것으로 본다. */
  echo?: number;
  /** 문제가 보이고 이 시간(ms) 안에 채점하면 너무 빠른 것으로 본다. */
  fastAnswer?: number;
  /** 문제 푼 시간들의 차이가 이 값(ms) 이하면 지나치게 일정한 것으로 본다. */
  regularSpread?: number;
  /** 일정한지 따지기 시작하는 문제 수 */
  regularCount?: number;
}

export interface AnswerFinding {
  kind: 'fast-answer' | 'regular-answers';
  /** fast-answer 는 걸린 시간(ms), regular-answers 는 가장 긴 것과 짧은 것의 차이(ms) */
  value: number;
}

export function createSuspicionTracker(options: SuspicionOptions = {}) {
  const { jump = 60, echo = 100, fastAnswer = 1500, regularSpread = 250, regularCount = 3 } = options;

  /** 마지막으로 본 포인터 위치. 모르면 null */
  let last: PointerPoint | null = null;
  /** 마지막 움직임이 한 번에 건너뛴 것이었는지. 그 뒤로 조금이라도 더 움직이면 풀린다. */
  let jumped = false;
  let lastInput = Number.NEGATIVE_INFINITY;
  const shownAt = new Map<string, number>();
  const durations: number[] = [];
  let regularReported = false;

  const far = (a: PointerPoint, b: PointerPoint) => Math.hypot(a.x - b.x, a.y - b.y) >= jump;

  return {
    /** 포인터가 움직임 (pointermove) */
    move(point: PointerPoint): void {
      jumped = last !== null && far(last, point);
      last = { x: point.x, y: point.y };
    },
    /** 포인터가 플레이어 밖으로 나갔거나 창이 가려져서, 어디 있는지 모르게 됨 */
    leave(): void {
      last = null;
      jumped = false;
    },
    /** 사용자 입력(키 누름, 포인터 누름)이 있었음 */
    input(now: number): void {
      lastInput = now;
    },
    /** 클릭이 남. 의심스러우면 그 종류를 돌려준다. */
    click(sample: ClickSample, now: number): 'scripted' | 'pathless' | null {
      if (!sample.trusted) return now - lastInput <= echo ? null : 'scripted';
      lastInput = now;
      const byMouse = sample.pointerType === 'mouse' && sample.detail > 0;
      const pathless = byMouse && last !== null && (jumped || far(last, sample));
      last = { x: sample.x, y: sample.y };
      jumped = false;
      return pathless ? 'pathless' : null;
    },
    /** 문제가 읽을 수 있게 보임 (대화상자가 열렸거나 영상 위에 펼쳐짐) */
    questionShown(id: string, now: number): void {
      shownAt.set(id, now);
    },
    /** 문제를 채점함 */
    answered(id: string, now: number): AnswerFinding[] {
      const shown = shownAt.get(id);
      if (shown === undefined) return [];
      shownAt.delete(id);
      const took = now - shown;
      const findings: AnswerFinding[] = [];
      if (took < fastAnswer) findings.push({ kind: 'fast-answer', value: took });
      durations.push(took);
      if (!regularReported && durations.length >= regularCount) {
        const spread = Math.max(...durations) - Math.min(...durations);
        if (spread <= regularSpread) {
          regularReported = true;
          findings.push({ kind: 'regular-answers', value: spread });
        }
      }
      return findings;
    },
  };
}

export type SuspicionTracker = ReturnType<typeof createSuspicionTracker>;
