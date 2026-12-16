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

/** H5P.InteractiveVideo 인스턴스 (iframe 안의 H5P.instances[0]) */
export interface InteractiveVideoInstance {
  video: H5PVideo;
  controls?: { $slider?: JQueryish };
  /** override.preventSkippingMode. 탐색할 때마다 읽으므로 재생 중에 바꿔도 적용된다. */
  preventSkippingMode: 'none' | 'forward' | 'both';
  /** H5P 가 기록하는, 가장 멀리 재생한 시각 */
  maxTimeReached: number;
  isSkippingProhibited(time?: number): boolean;
  seek(time: number, options?: { force?: boolean }): void;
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
  | { kind: 'speed'; from: number; to: number };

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
