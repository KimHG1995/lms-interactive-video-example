// 의심스러운 클릭이 잡히면 플레이어를 잠그고 사람인지 확인한다 (정책의 challengeSuspicious).
// 확인은 Cloudflare Turnstile 위젯이 하고, 낸 토큰은 넘겨받은 verify 로 서버에서 검증한다.
// 단계는 challenge.ts 가 따지고, 여기서는 화면(플레이어를 덮는 창)과 잠금을 맡는다.
//
// 잠그는 동안 하는 일
//   1. 영상을 멈추고, 누가 다시 재생시키면 또 멈춘다.
//   2. 플레이어를 덮는 창을 띄우고 iframe 을 inert 로 만들어 사람의 입력이 닿지 않게 한다.
//   3. iframe 안에 직접 보내는 클릭과 키 입력(스크립트가 만든 것)은 캡처 단계에서 삼킨다.
//      확인을 띄운 바로 그 클릭도 여기서 삼켜지므로, 의심스러운 클릭은 효과를 내지 못한다.
import {
  CHALLENGE_ACTION,
  type ChallengeCause,
  type ChallengeFailure,
  challengeCause,
  createChallengeGate,
} from './challenge.ts';
import { type TurnstileApi, loadTurnstile } from './turnstile.ts';
import type { ChallengeEvent, InteractiveVideoInstance, Suspicion } from './types.ts';

/** 서버가 토큰을 받아들였는지. code 는 거절한 까닭(오류 코드) */
export interface ChallengeVerdict {
  success: boolean;
  code?: string;
}

export interface ChallengeConfig {
  /** Cloudflare Turnstile 사이트 키 */
  sitekey: string;
  /**
   * 위젯이 낸 토큰을 서버에서 검증한다 (Cloudflare 의 siteverify 를 부르는 백엔드).
   * 없으면 위젯의 통과만 믿는다. 그러면 화면 쪽 스크립트로 뚫을 수 있으므로 실제 서비스에서는 꼭 넣는다.
   * 서버에 닿지 못했으면 오류를 던진다 (거절과 구분한다).
   */
  verify?: (token: string, cause: ChallengeCause) => Promise<ChallengeVerdict>;
}

export interface Challenge {
  /** 지금 플레이어를 잠가 두었는지 */
  readonly locked: boolean;
  /** 의심 입력을 알린다. 사람 확인을 띄울 종류면 띄운다. */
  suspect(suspicion: Suspicion): void;
  /** 설정을 바꾼다. null 이면 끈 것이고, 띄워 둔 확인을 거두고 잠금을 푼다. */
  update(config: ChallengeConfig | null): void;
  destroy(): void;
}

export interface ChallengeOptions {
  iframe: HTMLIFrameElement;
  instance: InteractiveVideoInstance;
  onEvent: (event: ChallengeEvent) => void;
  /** 잠금이 풀린 뒤. 그동안 포인터가 어디로 갔는지 모르므로 위치 기억을 지울 때 쓴다. */
  onRelease?: () => void;
}

const TEXT = {
  title: '사람인지 확인합니다',
  body: '자동 조작으로 보이는 클릭이 있어 영상을 멈췄습니다. 확인을 마치면 이어서 볼 수 있습니다.',
  loading: '확인 도구를 불러오는 중입니다.',
  checking: '',
  verifying: '확인 결과를 검증하는 중입니다.',
  retry: '다시 시도',
} as const;

const FAILURES: Record<ChallengeFailure, string> = {
  unavailable: '확인 도구를 불러오지 못했습니다. 네트워크 연결을 확인하고 다시 시도해 주세요.',
  unsupported: '이 브라우저에서는 확인할 수 없습니다.',
  widget: '사람인지 확인하지 못했습니다. 다시 시도해 주세요.',
  rejected: '확인 결과가 받아들여지지 않았습니다. 다시 시도해 주세요.',
  unverified: '확인 결과를 검증하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
};

// 창은 iframe 을 감싼 틀(.h5p-iframe-wrapper) 안에 둔다. 전체 화면이 되는 요소가 그 틀이라서,
// 전체 화면이나 창 채우기 중에도 영상 위에 그대로 보인다. 그때는 틀이 스스로 위치 기준이 된다.
const CHALLENGE_CSS = `
.lms-challenge-host:not(.h5p-semi-fullscreen):not(:fullscreen) { position: relative; }
/* 플레이어를 덮되, 좁은 화면에서 안내가 플레이어보다 길면 그만큼 아래로 늘어난다. */
.lms-challenge {
  position: absolute; top: 0; right: 0; left: 0; z-index: 30; box-sizing: border-box; min-height: 100%;
  display: flex; align-items: center; justify-content: center; padding: 8px;
  background: rgba(17, 24, 39, 0.86);
}
.lms-challenge[hidden] { display: none; }
.lms-challenge-card {
  box-sizing: border-box; width: 100%; max-width: 348px;
  padding: 16px 12px; border-radius: 12px; outline: 0;
  background: #fff; color: #111827; font-size: 14px; line-height: 1.5; text-align: center;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
}
.lms-challenge-title { margin: 0 0 4px; font-size: 16px; font-weight: 700; }
.lms-challenge-body { margin: 0 0 12px; padding: 0 8px; color: #4b5563; font-size: 13px; }
.lms-challenge-widget { display: flex; justify-content: center; }
.lms-challenge-status { margin: 8px 0 0; padding: 0 8px; color: #4b5563; font-size: 13px; }
.lms-challenge-status:empty { display: none; }
.lms-challenge-status[data-tone="error"] { color: #b91c1c; }
.lms-challenge-retry {
  margin-top: 10px; padding: 8px 16px; border: 0; border-radius: 8px;
  background: #111827; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
}
.lms-challenge-retry[hidden] { display: none; }
`;

/** 잠근 동안 iframe 안에서 삼킬 입력 */
const SWALLOWED = [
  'click',
  'dblclick',
  'auxclick',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchend',
  'keydown',
  'keyup',
  'keypress',
] as const;

/** 보통 크기 위젯(300px)이 들어가지 않는 좁은 플레이어에서는 작은 위젯을 쓴다. */
const COMPACT_BELOW = 340;

let overlays = 0;

export function attachChallenge({ iframe, instance, onEvent, onRelease }: ChallengeOptions): Challenge {
  const frameDocument = iframe.contentDocument;
  const wrapper = iframe.parentElement;
  if (!frameDocument || !wrapper) return { locked: false, suspect() {}, update() {}, destroy() {} };
  const hostDocument = iframe.ownerDocument;
  const video = frameDocument.querySelector('video');
  const gate = createChallengeGate();
  let config: ChallengeConfig | null = null;
  let detached = false;
  /** 띄울 때 재생 중이었는지. 통과하면 이어서 재생한다. */
  let resume = false;
  /** 띄울 때의 재생 위치 (초) */
  let openedAt = 0;
  /** 위젯을 새로 그릴 때마다 올린다. 지난 위젯이 뒤늦게 부르는 콜백을 가려낸다. */
  let round = 0;
  let api: TurnstileApi | null = null;
  let widgetId: string | null = null;

  const cleanups: (() => void)[] = [];

  // ── 화면
  const style = hostDocument.createElement('style');
  style.textContent = CHALLENGE_CSS;
  hostDocument.head.append(style);
  cleanups.push(() => style.remove());
  wrapper.classList.add('lms-challenge-host');
  cleanups.push(() => wrapper.classList.remove('lms-challenge-host'));

  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
    const node = hostDocument.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  const titleId = `lms-challenge-title-${(overlays += 1)}`;
  const overlay = element('div', 'lms-challenge');
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', titleId);
  const card = element('div', 'lms-challenge-card');
  card.tabIndex = -1;
  const title = element('p', 'lms-challenge-title', TEXT.title);
  title.id = titleId;
  const widgetHost = element('div', 'lms-challenge-widget');
  const status = element('p', 'lms-challenge-status');
  status.setAttribute('role', 'status');
  const retryButton = element('button', 'lms-challenge-retry', TEXT.retry);
  retryButton.type = 'button';
  retryButton.hidden = true;
  card.append(title, element('p', 'lms-challenge-body', TEXT.body), widgetHost, status, retryButton);
  overlay.append(card);
  wrapper.append(overlay);
  cleanups.push(() => overlay.remove());

  const setStatus = (text: string, tone: 'info' | 'error' = 'info') => {
    status.textContent = text;
    status.dataset.tone = tone;
  };

  function clearWidget() {
    if (api && widgetId) {
      try {
        api.remove(widgetId);
      } catch {
        // 이미 지워진 위젯이면 그대로 둔다.
      }
    }
    widgetId = null;
    widgetHost.replaceChildren();
  }

  // ── 잠금
  function lock() {
    overlay.hidden = false;
    iframe.inert = true;
    card.focus({ preventScroll: true });
  }
  function unlock() {
    round += 1;
    clearWidget();
    overlay.hidden = true;
    iframe.inert = false;
    retryButton.hidden = true;
    setStatus('');
    onRelease?.();
  }

  // 의심 감시(suspicionWatch)보다 뒤에 붙어야 한다. 같은 문서에 건 리스너는 건 순서대로 불리므로,
  // 감시가 먼저 보고 기록한 다음에 여기서 삼킨다.
  const swallow = (event: Event) => {
    if (!gate.locked) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  };
  for (const type of SWALLOWED) {
    frameDocument.addEventListener(type, swallow, { capture: true, passive: false });
    cleanups.push(() => frameDocument.removeEventListener(type, swallow, { capture: true }));
  }
  if (video) {
    // 재생이 실제로 시작된 뒤에 멈춰야 play() 가 거부되지 않는다.
    const hold = () => {
      if (gate.locked) instance.pause();
    };
    video.addEventListener('playing', hold);
    cleanups.push(() => video.removeEventListener('playing', hold));
  }

  // ── 확인
  function fail(reason: ChallengeFailure, code?: string) {
    const cause = gate.cause;
    if (!cause || !gate.fail()) return;
    // 위젯이 스스로 실패를 알린 경우에는 위젯의 표시를 남겨 둔다. 나머지는 쓸모가 없으니 지운다.
    if (reason !== 'widget') clearWidget();
    setStatus(FAILURES[reason], 'error');
    retryButton.hidden = reason === 'unsupported';
    onEvent({ kind: 'failed', cause, at: openedAt, reason, ...(code ? { code } : {}) });
  }

  async function solved(token: string, mine: number) {
    const cause = gate.cause;
    if (!cause || !gate.solved()) return;
    const verify = config?.verify;
    if (verify) {
      setStatus(TEXT.verifying);
      let verdict: ChallengeVerdict;
      try {
        verdict = await verify(token, cause);
      } catch {
        if (mine === round) fail('unverified');
        return;
      }
      if (mine !== round) return;
      if (!verdict.success) return fail('rejected', verdict.code);
    }
    const took = gate.pass(performance.now());
    if (took === null) return;
    unlock();
    onEvent({ kind: 'passed', cause, at: openedAt, took, verified: verify !== undefined });
    if (resume) instance.play();
  }

  async function show() {
    const mine = (round += 1);
    const current = () => mine === round && !detached && gate.phase === 'checking';
    clearWidget();
    retryButton.hidden = true;
    setStatus(TEXT.loading);
    let loaded: TurnstileApi;
    try {
      loaded = await loadTurnstile();
    } catch {
      if (current()) fail('unavailable');
      return;
    }
    if (!current() || !config) return;
    api = loaded;
    setStatus(TEXT.checking);
    try {
      widgetId =
        loaded.render(widgetHost, {
          sitekey: config.sitekey,
          action: CHALLENGE_ACTION,
          cData: gate.cause ?? undefined,
          language: 'ko',
          theme: 'light',
          size: wrapper!.clientWidth < COMPACT_BELOW ? 'compact' : 'normal',
          // 실패하면 스스로 되풀이하지 않게 하고, 다시 시도 단추로 처음부터 확인한다.
          retry: 'never',
          callback: (token) => {
            if (mine === round) void solved(token, mine);
          },
          'error-callback': (code) => {
            if (mine === round) fail('widget', code === undefined ? undefined : String(code));
            return true;
          },
          'timeout-callback': () => {
            if (mine === round) fail('widget', 'timeout');
          },
          'unsupported-callback': () => {
            if (mine === round) fail('unsupported');
          },
        }) ?? null;
    } catch {
      fail('widget');
    }
  }

  retryButton.addEventListener('click', () => {
    if (gate.retry()) void show();
  });

  return {
    get locked() {
      return gate.locked;
    },
    suspect(suspicion) {
      const cause = challengeCause(suspicion.kind);
      if (!cause || !config || detached || !gate.open(cause, performance.now())) return;
      resume = video ? !video.paused : false;
      openedAt = suspicion.at;
      if (resume) instance.pause();
      lock();
      onEvent({ kind: 'opened', cause, at: openedAt });
      void show();
    },
    update(next) {
      config = next;
      if (!next) {
        if (gate.release()) unlock();
        return;
      }
      // 켜 두면 첫 확인이 바로 뜨도록 미리 불러 둔다. 여기서 실패해도 띄울 때 다시 시도한다.
      loadTurnstile().catch(() => {});
    },
    destroy() {
      detached = true;
      gate.release();
      round += 1;
      clearWidget();
      iframe.inert = false;
      for (const cleanup of cleanups.reverse()) cleanup();
    },
  };
}
