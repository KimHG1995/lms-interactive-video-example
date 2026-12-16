// 플레이어 제어 정책. 부정 수강(건너뛰기, 지나친 배속)을 막을 때 켜고 끄는 플래그 모음이다.
// React 컴포넌트의 props 로 넘기거나, 주소의 쿼리(?seek=locked&speed=1.5)로 읽는다.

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
}

export const DEFAULT_POLICY: PlayerPolicy = {
  seek: 'free',
  maxSpeed: 2,
  captions: true,
  fullscreen: true,
  pauseWhenHidden: false,
};

export const SEEK_MODES: readonly SeekMode[] = ['free', 'watched', 'locked'];
export const SPEED_LIMITS: readonly number[] = [1, 1.5, 2];

const FLAGS = { '0': false, '1': true } as const;
const flag = (value: string | null): boolean | undefined =>
  value !== null && value in FLAGS ? FLAGS[value as keyof typeof FLAGS] : undefined;

/** 주소의 쿼리 문자열을 정책으로 읽는다. 없거나 모르는 값은 base 의 값을 쓴다. */
export function parsePolicy(search: string, base: PlayerPolicy = DEFAULT_POLICY): PlayerPolicy {
  const query = new URLSearchParams(search);
  const seek = query.get('seek') as SeekMode | null;
  const speed = Number(query.get('speed') ?? Number.NaN);
  return {
    seek: seek !== null && SEEK_MODES.includes(seek) ? seek : base.seek,
    maxSpeed: SPEED_LIMITS.includes(speed) ? speed : base.maxSpeed,
    captions: flag(query.get('captions')) ?? base.captions,
    fullscreen: flag(query.get('fullscreen')) ?? base.fullscreen,
    pauseWhenHidden: flag(query.get('pauseHidden')) ?? base.pauseWhenHidden,
  };
}

/** 정책을 쿼리 문자열로 바꾼다. base 와 같은 값은 뺀다. */
export function serializePolicy(policy: PlayerPolicy, base: PlayerPolicy = DEFAULT_POLICY): string {
  const query = new URLSearchParams();
  if (policy.seek !== base.seek) query.set('seek', policy.seek);
  if (policy.maxSpeed !== base.maxSpeed) query.set('speed', String(policy.maxSpeed));
  if (policy.captions !== base.captions) query.set('captions', policy.captions ? '1' : '0');
  if (policy.fullscreen !== base.fullscreen) query.set('fullscreen', policy.fullscreen ? '1' : '0');
  if (policy.pauseWhenHidden !== base.pauseWhenHidden) {
    query.set('pauseHidden', policy.pauseWhenHidden ? '1' : '0');
  }
  return query.toString();
}

/** H5P Interactive Video 의 override.preventSkippingMode 에 해당하는 값 */
export function skippingModeOf(seek: SeekMode): 'none' | 'forward' | 'both' {
  return ({ free: 'none', watched: 'forward', locked: 'both' } as const)[seek];
}

/** 배속 메뉴에서 감출 배속 */
export function hiddenRates(rates: readonly number[], maxSpeed: number): number[] {
  return rates.filter((rate) => rate > maxSpeed);
}
