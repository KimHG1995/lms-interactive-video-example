// 플레이어 제어 정책. 부정 수강(건너뛰기, 지나친 배속, 문제 건너뛰기)을 막을 때 켜고 끄는 플래그 모음이다.
// React 컴포넌트의 props 로 넘기거나, 주소의 쿼리(?seek=locked&speed=1.5&answer=1)로 읽는다.

/** 타임라인 탐색 방식. free 자유, watched 본 곳까지만, locked 전부 금지 */
export type SeekMode = 'free' | 'watched' | 'locked';

export interface PlayerPolicy {
  seek: SeekMode;
  /** 고를 수 있는 최고 배속. 1 이면 배속 버튼을 숨긴다. */
  maxSpeed: number;
  /** 자막 버튼을 보여 줄지 */
  captions: boolean;
  /** 전체 화면 버튼을 보여 줄지 */
  fullscreen: boolean;
  /** 다른 탭이나 창으로 가면 영상을 멈출지 */
  pauseWhenHidden: boolean;
  /** 문제를 풀어야 그 뒤 구간으로 넘어갈 수 있게 할지 */
  requireAnswer: boolean;
  /** 채점한 뒤 "다시 시도" 버튼을 보여 줄지 */
  retry: boolean;
  /** 채점한 뒤 "해답 보기" 버튼을 보여 줄지 */
  solutions: boolean;
  /** 플레이어 위에서 마우스 오른쪽 버튼 메뉴를 허용할지. 영상 화면 위는 H5P 가 늘 막는다. */
  contextMenu: boolean;
  /** 자동 조작(스크립트, 원격 조종 도구)으로 의심되는 입력을 기록할지. 막지는 않고 onSuspicion 으로 알린다. */
  detectAutomation: boolean;
  /**
   * 이벤트만 찍히는 클릭(스크립트 클릭, 경로 없는 클릭)이 잡히면 영상을 멈추고 사람인지 확인할지.
   * 켜면 의심 입력도 함께 기록한다. 확인에는 컴포넌트의 challenge 설정(Cloudflare Turnstile 사이트 키)이 필요하다.
   */
  challengeSuspicious: boolean;
  /**
   * 의심이 이 횟수만큼 쌓이면 수강을 잠그고 본인 확인을 요구한다. 0 이면 잠그지 않는다.
   * 켜면 의심 입력도 함께 기록한다. 본인 확인에는 컴포넌트의 identity 설정이 필요하다.
   * 사람 확인을 통과했는지와 상관없이 센다. 에이전트는 사람 확인을 통과하기 때문이다.
   */
  lockAfter: number;
}

export const DEFAULT_POLICY: PlayerPolicy = {
  seek: 'free',
  maxSpeed: 2,
  captions: true,
  fullscreen: true,
  pauseWhenHidden: false,
  requireAnswer: false,
  retry: true,
  solutions: true,
  contextMenu: true,
  detectAutomation: false,
  challengeSuspicious: false,
  lockAfter: 0,
};

export const SEEK_MODES: readonly SeekMode[] = ['free', 'watched', 'locked'];
export const SPEED_LIMITS: readonly number[] = [1, 1.5, 2];
/** 의심 누적 잠금으로 고를 수 있는 횟수. 0 은 끔 */
export const LOCK_LIMITS: readonly number[] = [0, 1, 3, 5];

const FLAGS = { '0': false, '1': true } as const;
const flag = (value: string | null): boolean | undefined =>
  value !== null && value in FLAGS ? FLAGS[value as keyof typeof FLAGS] : undefined;

/** 주소의 쿼리 문자열을 정책으로 읽는다. 없거나 모르는 값은 base 의 값을 쓴다. */
export function parsePolicy(search: string, base: PlayerPolicy = DEFAULT_POLICY): PlayerPolicy {
  const query = new URLSearchParams(search);
  const seek = query.get('seek') as SeekMode | null;
  const speed = Number(query.get('speed') ?? Number.NaN);
  const lock = Number(query.get('lock') ?? Number.NaN);
  return {
    seek: seek !== null && SEEK_MODES.includes(seek) ? seek : base.seek,
    maxSpeed: SPEED_LIMITS.includes(speed) ? speed : base.maxSpeed,
    captions: flag(query.get('captions')) ?? base.captions,
    fullscreen: flag(query.get('fullscreen')) ?? base.fullscreen,
    pauseWhenHidden: flag(query.get('pauseHidden')) ?? base.pauseWhenHidden,
    requireAnswer: flag(query.get('answer')) ?? base.requireAnswer,
    retry: flag(query.get('retry')) ?? base.retry,
    solutions: flag(query.get('solutions')) ?? base.solutions,
    contextMenu: flag(query.get('menu')) ?? base.contextMenu,
    detectAutomation: flag(query.get('auto')) ?? base.detectAutomation,
    challengeSuspicious: flag(query.get('captcha')) ?? base.challengeSuspicious,
    lockAfter: LOCK_LIMITS.includes(lock) ? lock : base.lockAfter,
  };
}

/** 켜고 끄는 플래그와 주소에서 쓰는 이름 */
const BOOLEAN_FLAGS = [
  ['captions', 'captions'],
  ['fullscreen', 'fullscreen'],
  ['pauseWhenHidden', 'pauseHidden'],
  ['requireAnswer', 'answer'],
  ['retry', 'retry'],
  ['solutions', 'solutions'],
  ['contextMenu', 'menu'],
  ['detectAutomation', 'auto'],
  ['challengeSuspicious', 'captcha'],
] as const;

/** 정책을 쿼리 문자열로 바꾼다. base 와 같은 값은 뺀다. */
export function serializePolicy(policy: PlayerPolicy, base: PlayerPolicy = DEFAULT_POLICY): string {
  const query = new URLSearchParams();
  if (policy.seek !== base.seek) query.set('seek', policy.seek);
  if (policy.maxSpeed !== base.maxSpeed) query.set('speed', String(policy.maxSpeed));
  for (const [key, name] of BOOLEAN_FLAGS) {
    if (policy[key] !== base[key]) query.set(name, policy[key] ? '1' : '0');
  }
  if (policy.lockAfter !== base.lockAfter) query.set('lock', String(policy.lockAfter));
  return query.toString();
}

/** 플레이어 안의 입력을 지켜볼지. 의심 기록, 사람 확인, 의심 누적 잠금 가운데 하나라도 켜면 본다. */
export function watchesAutomation(policy: PlayerPolicy): boolean {
  return policy.detectAutomation || policy.challengeSuspicious || policy.lockAfter > 0;
}

/** H5P Interactive Video 의 override.preventSkippingMode 에 해당하는 값 */
export function skippingModeOf(seek: SeekMode): 'none' | 'forward' | 'both' {
  return ({ free: 'none', watched: 'forward', locked: 'both' } as const)[seek];
}

/** 배속 메뉴에서 감출 배속 */
export function hiddenRates(rates: readonly number[], maxSpeed: number): number[] {
  return rates.filter((rate) => rate > maxSpeed);
}
