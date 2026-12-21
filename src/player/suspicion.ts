// 사람이 직접 조작한 것이 아닐 수 있는 입력을 가려낸다. 막지는 않고 기록할 거리만 낸다.
// 어림짐작이다. 보조 기기(음성 제어, 스위치 제어, 키보드로 포인터를 옮기는 마우스 키)가 걸릴 수 있고,
// 사람 손처럼 속도를 바꿔 가며 움직이는 자동 조작은 걸리지 않는다.
// 판정이 아니라 서버에서 다른 기록과 함께 볼 참고 자료로 쓴다.

/**
 * webdriver        브라우저가 자동화 도구로 조종되고 있다고 스스로 밝힘 (navigator.webdriver)
 * headless         화면 없이 도는 브라우저라고 스스로 밝힘 (User-Agent 의 HeadlessChrome)
 * software-gpu     그래픽을 소프트웨어로 그림. 화면 없는 서버의 브라우저가 그렇지만 가상 PC, 원격 PC 도 그렇다
 * scripted         스크립트가 만든 클릭 (isTrusted 가 false). 예: element.click()
 * pathless         마우스가 오는 경로 없이 한 번에 건너뛰어 와서 누른 클릭. 원격 조종 도구가 좌표로 누를 때 생긴다
 * robotic          똑같은 걸음으로 곧게 이어진 경로로 와서 누른 클릭. 자동화 도구가 경로를 흉내 낼 때 생긴다
 * no-input-play    사용자 입력이 없었는데 재생이 시작됨. 스크립트가 영상을 직접 재생시킬 때 생긴다
 * no-input-answer  문제가 보인 뒤로 사용자 입력이 없었는데 채점됨
 * fast-answer      문제가 보이고 읽을 틈도 없이 채점함
 * regular-answers  여러 문제를 거의 똑같은 시간에 풂
 */
export type SuspicionKind =
  | 'webdriver'
  | 'headless'
  | 'software-gpu'
  | 'scripted'
  | 'pathless'
  | 'robotic'
  | 'no-input-play'
  | 'no-input-answer'
  | 'fast-answer'
  | 'regular-answers';

/** 클릭을 보고 짚는 의심 */
export type ClickSuspicion = Extract<SuspicionKind, 'scripted' | 'pathless' | 'robotic'>;

/**
 * 사람이 걸릴 일이 드물어 누적해서 셀 만한 의심. 정책의 lockAfter 가 이것을 센다.
 * 가상 PC 의 소프트웨어 그래픽이나 빨리 푼 문제는 사람도 흔히 걸리므로 참고로만 적는다.
 */
const STRIKES: ReadonlySet<SuspicionKind> = new Set<SuspicionKind>([
  'webdriver',
  'headless',
  'scripted',
  'pathless',
  'robotic',
  'no-input-play',
  'no-input-answer',
]);

export function countsAsStrike(kind: SuspicionKind): boolean {
  return STRIKES.has(kind);
}

export interface BrowserEnvironment {
  /** navigator.webdriver */
  webdriver: boolean;
  /** navigator.userAgent */
  userAgent: string;
  /** WebGL 이 알려 주는 그래픽 장치 이름. 읽지 못했으면 null */
  renderer: string | null;
}

/** 브라우저가 스스로 알려 주는 것 가운데 자동 조작과 얽힌 것을 고른다. */
export function environmentFindings(environment: BrowserEnvironment): SuspicionKind[] {
  const findings: SuspicionKind[] = [];
  if (environment.webdriver) findings.push('webdriver');
  if (/HeadlessChrome/i.test(environment.userAgent)) findings.push('headless');
  if (environment.renderer && /swiftshader|llvmpipe|softpipe|basic render driver|software/i.test(environment.renderer)) {
    findings.push('software-gpu');
  }
  return findings;
}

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
  /** 똑같은 걸음이 이 횟수(점의 수)만큼 이어지면 기계적인 경로로 본다. */
  pathRun?: number;
  /** 기계적인 경로로 볼 걸음의 최소 길이(px). 천천히 움직이면 사람 손도 한 칸씩 고르게 찍힌다. */
  pathStep?: number;
  /** 마지막 사용자 입력에서 이 시간(ms)이 지나 시작된 재생은 입력 없이 시작된 것으로 본다. */
  idle?: number;
}

export interface AnswerFinding {
  kind: 'fast-answer' | 'regular-answers' | 'no-input-answer';
  /** fast-answer, no-input-answer 는 걸린 시간(ms), regular-answers 는 가장 긴 것과 짧은 것의 차이(ms) */
  value: number;
}

/** 좌표가 정수로 반올림되며 생기는 어긋남. 이 안에서 일정하면 같은 걸음으로 본다. */
const ROUNDING = 1;

/**
 * 점들이 같은 걸음으로 곧게 이어지는지. 첫 점과 끝 점을 잇는 등간격 위치에서 모든 점이 반올림 오차 안에 있어야 한다.
 * 사람 손은 속도가 계속 바뀌어서, 걸음마다 한두 칸씩만 달라도 몇 걸음 안에 이 범위를 벗어난다.
 */
export function isEvenPath(points: readonly PointerPoint[], minStep: number): boolean {
  const count = points.length - 1;
  if (count < 2) return false;
  const first = points[0]!;
  const final = points[count]!;
  const stepX = (final.x - first.x) / count;
  const stepY = (final.y - first.y) / count;
  if (Math.hypot(stepX, stepY) < minStep) return false;
  return points.every(
    (point, index) =>
      Math.abs(point.x - (first.x + stepX * index)) <= ROUNDING &&
      Math.abs(point.y - (first.y + stepY * index)) <= ROUNDING,
  );
}

export function createSuspicionTracker(options: SuspicionOptions = {}) {
  const {
    jump = 60,
    echo = 100,
    fastAnswer = 1500,
    regularSpread = 250,
    regularCount = 3,
    pathRun = 12,
    pathStep = 5,
    idle = 5000,
  } = options;

  /** 마지막으로 본 포인터 위치. 모르면 null */
  let last: PointerPoint | null = null;
  /** 마지막 움직임이 한 번에 건너뛴 것이었는지. 그 뒤로 조금이라도 더 움직이면 풀린다. */
  let jumped = false;
  /** 지난 클릭 뒤로 지나온 자리 가운데 최근 것 (pathRun 개까지) */
  let trail: PointerPoint[] = [];
  /** 지난 클릭 뒤로 기계적인 구간이 있었는지 */
  let even = false;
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
      trail.push(last);
      if (trail.length > pathRun) trail.shift();
      if (trail.length === pathRun && isEvenPath(trail, pathStep)) even = true;
    },
    /** 포인터가 화면 밖으로 나갔거나 창이 가려져서, 어디 있는지 모르게 됨 */
    leave(): void {
      last = null;
      jumped = false;
      trail = [];
      even = false;
    },
    /** 사용자 입력(키 누름, 포인터 누름)이 있었음 */
    input(now: number): void {
      lastInput = now;
    },
    /** 클릭이 남. 의심스러우면 그 종류를 돌려준다. */
    click(sample: ClickSample, now: number): ClickSuspicion | null {
      if (!sample.trusted) return now - lastInput <= echo ? null : 'scripted';
      lastInput = now;
      const byMouse = sample.pointerType === 'mouse' && sample.detail > 0;
      const pathless = byMouse && last !== null && (jumped || far(last, sample));
      const robotic = byMouse && even;
      last = { x: sample.x, y: sample.y };
      jumped = false;
      trail = [];
      even = false;
      if (pathless) return 'pathless';
      return robotic ? 'robotic' : null;
    },
    /** 영상 재생이 시작됨. 사용자 입력 없이 시작됐으면 알린다. */
    played(now: number): 'no-input-play' | null {
      return now - lastInput > idle ? 'no-input-play' : null;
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
      if (lastInput < shown) findings.push({ kind: 'no-input-answer', value: took });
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
