// 실제 키가 없을 때 쓰는 Cloudflare Turnstile 시험용 사이트 키.
// Cloudflare 가 공개한 값이고 어느 주소(localhost 포함)에서나 돈다. 실제 판정은 하지 않고 정해진 결과만 낸다.
// 기본은 늘 통과하는 키다. 실패하는 경우를 볼 때만 주소에 ?turnstile=block 처럼 붙인다 (화면에는 고르는 곳이 없다).
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
import type { KeyState } from '../server/siteverify.ts';

export const TURNSTILE_SCENARIOS = {
  /** 위젯이 잠깐 돌고 스스로 통과 */
  pass: { sitekey: '1x00000000000000000000AA' },
  /** 위젯이 사람으로 확인하지 못함 */
  block: { sitekey: '2x00000000000000000000AB' },
  /** 체크 상자를 눌러야 통과 */
  interactive: { sitekey: '3x00000000000000000000FF' },
  /** 위젯은 통과하고, 서버가 늘 실패하는 비밀 키로 거절 */
  reject: { sitekey: '1x00000000000000000000AA' },
} as const;

export type TurnstileScenario = keyof typeof TURNSTILE_SCENARIOS;

const isScenario = (value: string | null): value is TurnstileScenario =>
  value !== null && Object.hasOwn(TURNSTILE_SCENARIOS, value);

/** 주소의 ?turnstile=block 같은 값을 읽는다. 없거나 모르는 값이면 pass */
export function parseScenario(search: string): TurnstileScenario {
  const value = new URLSearchParams(search).get('turnstile');
  return isScenario(value) ? value : 'pass';
}

/** 주소로 고를 수 있는 시험 상황. 시험용 키일 때만 뜻이 있고, 서버 거절은 토큰을 검증해 줄 서버가 있어야 한다. */
export function scenariosFor(hasServer: boolean, keys: KeyState = 'test'): TurnstileScenario[] {
  if (keys !== 'test') return [];
  return hasServer ? ['pass', 'block', 'interactive', 'reject'] : ['pass', 'block', 'interactive'];
}

export const KEY_LABELS: Record<KeyState, string> = {
  test: '시험용 키',
  live: '실제 키',
  'no-secret': '설정 미완성 (비밀 키 없음)',
  'no-sitekey': '설정 미완성 (사이트 키 없음)',
};

const KEY_FILE = '.env.development.local';

/** 어떤 키로 확인하고, 토큰을 누가 검증하는지 */
export function describeKeys(state: KeyState, verified: boolean): string {
  if (state === 'no-secret') {
    return `사이트 키만 있고 비밀 키(TURNSTILE_SECRET)가 없습니다. 검증이 늘 실패하니 ${KEY_FILE} 을 확인해 주세요.`;
  }
  if (state === 'no-sitekey') {
    return `비밀 키만 있고 사이트 키(VITE_TURNSTILE_SITEKEY)가 없습니다. 검증이 늘 실패하니 ${KEY_FILE} 을 확인해 주세요.`;
  }
  const live = state === 'live';
  const judge = live
    ? '실제 사이트 키라서 Cloudflare 가 직접 판정합니다.'
    : 'Cloudflare 의 시험용 키라서 실제 판정은 하지 않고 정해진 결과만 냅니다.';
  if (!verified) return `${judge} 검증할 서버가 없어 위젯의 통과만 믿습니다.`;
  return `${judge} 위젯이 낸 토큰은 ${live ? '서버가 비밀 키로' : '개발 서버가'} 검증합니다.`;
}
