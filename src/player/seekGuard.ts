// <video> 요소에서 일어나는 탐색을 지켜보다가 정책에 어긋나면 되돌릴 시각을 알려 준다.
// 화면의 탐색 막대를 막는 것만으로는 개발자 도구에서 video.currentTime 을 바꾸는 식의 우회를
// 막지 못하므로, 실제 재생 위치를 기준으로 한 번 더 검사한다. DOM 을 모르는 순수 로직이다.
import type { SeekMode } from './policy.ts';

/** 같은 위치로 볼 오차 (초). 브라우저가 탐색 위치를 키프레임 근처로 조금 옮길 수 있다. */
const EPSILON = 0.35;
/** 미리 알린 이동이 유효한 시간 (밀리초) */
const EXPECT_TTL_MS = 1500;

export interface SeekGuard {
  setMode(mode: SeekMode): void;
  /** 플레이어가 스스로 하는 이동(허용된 탐색, 오답 분기)을 미리 알린다. */
  expect(time: number, now: number): void;
  /** 재생 위치가 바뀔 때마다 부른다. */
  onTimeUpdate(time: number): void;
  /** 영상이 끝났을 때 부른다. */
  onEnded(): void;
  /** 탐색이 일어났을 때 부른다. 막아야 하면 되돌아갈 시각을, 괜찮으면 null 을 돌려준다. */
  onSeek(target: number, now: number): number | null;
  /**
   * 지금까지 도달한 가장 먼 시각 (초). 건너뛰기를 막는 방식에서는 이어서 본 가장 먼 곳과 같지만,
   * 자유 탐색에서는 건너뛴 위치도 들어간다. 실제로 본 구간은 watchLog 가 따로 센다.
   */
  readonly maxWatched: number;
}

export function createSeekGuard(initialMode: SeekMode = 'free'): SeekGuard {
  let mode = initialMode;
  let maxWatched = 0;
  let lastTime = 0;
  let ended = false;
  let expected: { time: number; until: number } | null = null;
  /** 막은 이동을 되돌리는 중이면 되돌아갈 시각 */
  let reverting: number | null = null;

  const near = (a: number, b: number) => Math.abs(a - b) <= EPSILON;

  return {
    setMode(next) {
      mode = next;
    },

    expect(time, now) {
      expected = { time, until: now + EXPECT_TTL_MS };
    },

    onTimeUpdate(time) {
      if (reverting !== null) {
        // 되돌리기가 끝나기 전에 들어온, 막힌 위치의 시각은 버린다.
        if (!near(time, reverting)) return;
        reverting = null;
      }
      lastTime = time;
      if (time > maxWatched) maxWatched = time;
      if (time < maxWatched - EPSILON) ended = false;
    },

    onEnded() {
      ended = true;
    },

    onSeek(target, now) {
      const allow = () => {
        reverting = null;
        lastTime = target;
        return null;
      };
      if (reverting !== null && near(target, reverting)) return allow();
      if (expected !== null && now <= expected.until && near(target, expected.time)) return allow();
      if (mode === 'free') return allow();
      // 끝까지 본 뒤 재생을 누르면 브라우저가 처음으로 되감는다.
      if (ended && target <= EPSILON) {
        ended = false;
        return allow();
      }
      if (mode === 'watched' && target <= maxWatched + EPSILON) return allow();
      if (mode === 'locked' && near(target, lastTime)) return allow();

      reverting = lastTime;
      return lastTime;
    },

    get maxWatched() {
      return maxWatched;
    },
  };
}
