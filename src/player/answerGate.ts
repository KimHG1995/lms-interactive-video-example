// "문제를 풀어야 진행" 을 판단한다. 풀지 않은 문항이 나온 자리에서 재생을 붙잡고, 지나쳤으면 그 문항으로 돌려보낸다.

export interface GateItem {
  /** 문항이 보이기 시작하는 시각 (초) */
  from: number;
  answered: boolean;
}

export interface Pending<T> {
  /** 풀어야 하는 문항 */
  item: T;
  /** 그 문항을 지나쳤는지. 지나쳤으면 문항 위치로 되돌려야 한다. */
  passed: boolean;
}

/**
 * 문항이 나온 뒤 이만큼(영상 시간, 초)까지는 "문항이 나온 자리"로 본다.
 * 브라우저가 재생 위치를 알려 주는 간격(최대 0.25초)보다 길어야 자연스럽게 도착한 것을 건너뛰기로 오해하지 않는다.
 */
export const GATE_SLACK = 0.35;

/** 문항을 채점했을 때 나오는 xAPI 동사. 오답이어도 나온다. */
export const GRADED_VERBS: readonly string[] = ['answered', 'completed'];

/**
 * 지금 시각에서 풀어야 하는 문항. 가장 이른 미응답 문항이 이미 나왔으면 그 문항을 돌려준다.
 * 막을 것이 없으면 null. 배속 재생 중에는 slack 을 배속만큼 넓혀서 넘긴다.
 */
export function pendingItem<T extends GateItem>(
  items: readonly T[],
  time: number,
  slack: number = GATE_SLACK,
): Pending<T> | null {
  let item: T | null = null;
  for (const candidate of items) {
    if (!candidate.answered && (item === null || candidate.from < item.from)) item = candidate;
  }
  if (item === null || time < item.from) return null;
  return { item, passed: time > item.from + slack };
}
