// H5P 쪽 객체 가운데 이 예제가 건드리는 부분만 적은 타입이다.
// H5P Interactive Video 1.27, H5P.Video 1.6 기준이며 공식 타입 선언은 없다.
import type { H5PCore } from './fullscreenFallback.ts';

/** H5P.Video (HTML5 영상 처리기) */
export interface H5PVideo {
  seek(time: number): void;
  setPlaybackRate(rate: number): void;
  getPlaybackRates?(): number[];
}

interface JQueryish {
  get(index: number): HTMLElement | undefined;
  /** jQuery UI 슬라이더 */
  slider(action: 'enable' | 'disable'): unknown;
}

/** 영상 위에 나오는 문항 하나 (H5P.InteractiveVideo 의 Interaction) */
export interface H5PInteraction {
  /** 보이는 구간 (초). to 는 사라지는 시각이다. */
  getDuration(): { from: number; to: number };
  /** 채점되는 문항인지. 텍스트, 그림 같은 안내는 false */
  isAnswerable(): boolean;
  /** 이 문항이 마지막으로 낸 xAPI 동사. 채점하면 answered 나 completed 가 된다. */
  getLastXAPIVerb(): string | undefined;
  on(type: 'xAPI', listener: (event: { getVerb(): string }) => void): void;
}

/** H5P.InteractiveVideo 인스턴스 (iframe 안의 H5P.instances[0]) */
export interface InteractiveVideoInstance {
  interactions?: H5PInteraction[];
  /** H5P 이벤트를 낸다. 'resize' 를 내면 iframe 높이를 다시 잰다 */
  trigger?(event: string): void;
  video: H5PVideo;
  controls?: { $slider?: JQueryish };
  /** override.preventSkippingMode. 탐색할 때마다 읽으므로 재생 중에 바꿔도 적용된다. */
  preventSkippingMode: 'none' | 'forward' | 'both';
  /** H5P 가 기록하는, 가장 멀리 재생한 시각 */
  maxTimeReached: number;
  isSkippingProhibited(time?: number): boolean;
  seek(time: number, options?: { force?: boolean }): void;
  /** 그 시각에 맞춰 탐색 막대와 문항 표시를 갱신한다. once 가 true 면 한 번만 한다. */
  timeUpdate?(time: number, once?: boolean): void;
  play(): void;
  pause(): void;
  showPreventSkippingMessage?(position: { x: number; y?: number }, message?: string): void;
  /** 문항 대화상자 */
  dnb?: { dialog?: { isOpen(): boolean; close(): void } };
}

export type { H5PCore };

export interface Score {
  raw: number;
  max: number;
}

/** xAPI 문장 가운데 이 예제가 읽는 부분 */
export interface XapiStatement {
  verb: { id: string };
  object?: {
    id?: string;
    definition?: { name?: Record<string, string>; description?: Record<string, string> };
  };
  context?: { contextActivities?: { parent?: { id: string }[] } };
  result?: { score?: Score; response?: string };
}

/** 재생 진도 (초) */
export interface Progress {
  currentTime: number;
  /** 건너뛰지 않고 이어서 본 가장 먼 시각 */
  maxWatched: number;
  duration: number;
}

/** 정책 때문에 막은 조작 */
export type BlockedAttempt =
  | { kind: 'seek'; from: number; to: number }
  | { kind: 'speed'; from: number; to: number }
  /** 풀지 않은 문제(from)를 두고 재생하거나 to 까지 건너뛰려 해서 문제 위치에 붙잡음 */
  | { kind: 'answer'; from: number; to: number };

declare global {
  interface Window {
    /** h5p-standalone 이 부모 창에 올리는 H5P 코어 */
    H5P?: Partial<H5PCore> & {
      instances?: unknown[];
      externalDispatcher?: {
        on(type: 'xAPI', listener: (event: { data: { statement: XapiStatement } }) => void): void;
        off(type: 'xAPI', listener: (event: { data: { statement: XapiStatement } }) => void): void;
      };
    };
  }
}
