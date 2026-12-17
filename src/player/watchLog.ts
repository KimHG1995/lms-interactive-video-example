// 실제로 재생한 구간을 모아 시청 시간과 시청률을 낸다. 건너뛴 사이는 세지 않는다.
// "가장 멀리 간 곳"은 탐색 막대로 건너뛰기만 해도 늘어나므로, 이수 판정에는 이쪽 값을 쓴다.

/** 재생한 구간 [시작, 끝] (초) */
export type WatchRange = [start: number, end: number];

export interface WatchSummary {
  /** 실제로 재생한 시간 (초). 같은 곳을 다시 봐도 한 번만 센다. */
  watchedSeconds: number;
  /** 실제로 재생한 구간. 시작 순서대로이고 서로 겹치지 않는다. */
  watchedRanges: WatchRange[];
  /** 시청률 (0 ~ 1). 실제로 재생한 시간을 영상 길이로 나눈 값 */
  completionRate: number;
}

/** 이어서 재생해도 브라우저가 구간을 끊어 적는 틈 (초). 이보다 좁은 틈은 메운다. */
const JOIN_GAP = 0.25;

/** 지금까지 모은 구간에 새로 재생한 구간을 더한다. 겹치거나 맞닿으면 합친다. */
export function addRanges(known: readonly WatchRange[], played: readonly WatchRange[]): WatchRange[] {
  const sorted = [...known, ...played]
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged: WatchRange[] = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1] + JOIN_GAP) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** 소수 셋째 자리까지만 남긴다. 부동소수 오차로 33.00000001 같은 값이 나가지 않게 한다. */
const round = (value: number) => Math.round(value * 1000) / 1000;

export function summarizeWatch(ranges: readonly WatchRange[], duration: number): WatchSummary {
  const watchedSeconds = round(ranges.reduce((sum, [start, end]) => sum + (end - start), 0));
  const completionRate = duration > 0 ? round(Math.min(1, watchedSeconds / duration)) : 0;
  return { watchedSeconds, watchedRanges: ranges.map(([start, end]) => [round(start), round(end)]), completionRate };
}
