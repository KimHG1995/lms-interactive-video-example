// H5P 쪽 객체 가운데 이 예제가 건드리는 부분만 적은 타입이다.
// H5P Interactive Video 1.27, H5P.Video 1.6 기준이며 공식 타입 선언은 없다.
import type { ChallengeCause, ChallengeFailure } from './challenge.ts';
import type { H5PCore } from './fullscreenFallback.ts';
import type { SuspicionKind } from './suspicion.ts';
import type { WatchSummary } from './watchLog.ts';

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
  /** 영상 위에 나타날 때 (단추든 펼친 문항이든) */
  on(type: 'display', listener: () => void): void;
  /** 영상 위에 놓인 요소. 단추이거나, 넓은 화면에서 펼쳐 보이는 문항(poster)이다. 안 보일 때는 없다. */
  getElement(): JQueryish | undefined;
  /** 단추로 보이는지. 좁은 화면에서는 모든 문항이 단추가 되고, 누르면 대화상자로 열린다. */
  isButton(): boolean;
  /** 지금 재생 위치에서 보이는지 */
  isVisible(): boolean;
}

/** H5P.InteractiveVideo 인스턴스 (iframe 안의 H5P.instances[0]) */
export interface InteractiveVideoInstance {
  interactions?: H5PInteraction[];
  /** H5P 이벤트를 낸다. 'resize' 를 내면 iframe 높이를 다시 잰다 */
  trigger?(event: unknown, ...rest: unknown[]): unknown;
  on?(type: string, listener: () => void): void;
  /** 좁은 화면용 배치인지. 틀 너비가 글자 크기의 30배보다 좁으면 켜진다. */
  isMobileView?: boolean;
  /** 틀 너비를 보고 좁은 화면용 배치를 켜고 끈다. 크기가 바뀔 때마다 불린다. */
  resizeMobileView?(): void;
  /** 꼭 풀어야 하는 문항(adaptivity.requireCompletion)이 풀리지 않은 채 떠 있는지 */
  hasUncompletedRequiredInteractions?(time?: number): boolean;
  /** 대화상자를 여는 동안 막아 둔 탭 이동 순서를 되돌린다 */
  restoreTabIndexes?(): void;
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
  /** 막힌 위치로 가려 할 때 탐색 막대 위에 안내를 띄운다. x 는 막대 왼쪽 끝에서 잰 거리(px) */
  showPreventSkippingMessage?(position: { x: number; y?: number }, message?: string): void;
  /** 위 안내가 쓰는 요소들. 처음 띄울 때의 문구로 만들어 두고 계속 재사용한다. */
  $preventSkippingMessage?: unknown;
  $preventSkippingMessageText?: unknown;
  $preventSkippingMessageTextA11y?: { remove(): void };
  /** 안내를 감추는 타이머 */
  preventSkippingWarningTimeout?: number;
  /** 문항 대화상자 */
  dnb?: {
    dialog?: {
      isOpen(): boolean;
      on?(type: 'open' | 'close', listener: () => void): void;
      /** instant 가 true 면 사라지는 효과 없이 바로 닫는다 */
      close(instant?: boolean): void;
      /** 틀 높이에 맞춰 안쪽 높이 한도를 다시 잰다 (틀을 채우는 대화상자만) */
      resize(): void;
    };
  };
}

export type { ChallengeCause, ChallengeFailure, H5PCore, SuspicionKind, WatchSummary };

/** 자동 조작으로 의심되어 기록한 입력이나 환경. 이것만으로 막지는 않는다. */
export interface Suspicion {
  kind: SuspicionKind;
  /** 그때의 재생 위치 (초) */
  at: number;
  /** 누른 대상 (scripted, pathless, robotic) */
  target?: string;
  /**
   * 걸린 시간 또는 시간 차이, ms (fast-answer, regular-answers, no-input-answer, fast-keys, regular-keys).
   * 빈칸의 글에서 짚은 것(silent-text, scripted-text, inserted-text, uncomposed-hangul, pasted-text)은 들어온 글자 수
   */
  value?: number;
  /** 덧붙이는 정보. software-gpu 는 그래픽 장치 이름 */
  note?: string;
}

/** 의심스러운 클릭 때문에 띄운 사람 확인의 경과 */
export type ChallengeEvent =
  /** 확인을 띄우고 플레이어를 잠금. at 은 그때의 재생 위치(초) */
  | { kind: 'opened'; cause: ChallengeCause; at: number }
  /** 통과해서 잠금을 품. took 은 띄운 때부터 걸린 시간(ms), verified 는 서버 검증까지 거쳤는지 */
  | { kind: 'passed'; cause: ChallengeCause; at: number; took: number; verified: boolean }
  /** 확인하지 못함. 다시 시도할 때까지 잠근 채로 둔다. code 는 위젯이나 서버가 알려 준 오류 코드 */
  | { kind: 'failed'; cause: ChallengeCause; at: number; reason: ChallengeFailure; code?: string };

/** 의심이 쌓여 수강을 잠근 일의 경과 (정책의 lockAfter) */
export type LockEvent =
  /** 의심이 정한 횟수에 닿아 잠금. at 은 그때의 재생 위치(초), cause 는 마지막으로 온 의심 */
  | { kind: 'locked'; at: number; strikes: number; cause: SuspicionKind }
  /**
   * 잠금을 품. took 은 잠근 때부터 걸린 시간(ms).
   * by 가 identity 면 본인 확인을 통과한 것이고, operator 면 운영자가 풀어 준 것(PlayerHandle.unlock)이다.
   */
  | { kind: 'released'; at: number; took: number; by: 'identity' | 'operator' }
  /** 본인 확인을 마치지 못함. 잠근 채로 둔다. code 는 확인 쪽이 알려 준 까닭 */
  | { kind: 'failed'; at: number; code?: string };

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
export interface Progress extends WatchSummary {
  /** 지금 재생 위치 */
  currentTime: number;
  /**
   * 가장 멀리 도달한 위치. 자유 탐색에서는 건너뛰기만 해도 늘어나므로 이수 판정에 쓰면 안 된다.
   * 이수 판정에는 watchedSeconds, watchedRanges, completionRate 를 쓴다.
   */
  maxReached: number;
  duration: number;
}

/** 정책 때문에 막은 조작. 화면 조작을 막은 것과 우회를 되돌린 것을 모두 알린다. */
export type BlockedAttempt =
  /**
   * 막힌 위치(to)로 이동하려 함. direct 가 false 면 탐색 막대, 책갈피 같은 화면 조작을 막은 것이고,
   * true 면 화면을 거치지 않고 재생 위치를 바꾼 것을 from 으로 되돌린 것이다.
   */
  | { kind: 'seek'; from: number; to: number; direct: boolean }
  /** 허용한 것보다 빠른 배속(to)을 from 으로 되돌림. 화면에는 고를 수 있는 배속만 나오므로 늘 우회다. */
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
