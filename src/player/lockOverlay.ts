// 의심이 쌓이면 플레이어를 잠그고 본인 확인을 요구한다 (정책의 lockAfter).
// 횟수와 단계는 lock.ts 가 따지고, 여기서는 화면(플레이어를 덮는 창)과 본인 확인의 진행을 맡는다.
// 본인 확인 자체는 넘겨받은 identity.confirm 이 한다 (패스키, 휴대폰 본인 인증 등).
// 잠근 동안에는 영상을 멈추고 플레이어를 얼린다 (freeze.ts).
import type { Freeze } from './freeze.ts';
import { createStrikeLedger } from './lock.ts';
import type { InteractiveVideoInstance, LockEvent, Suspicion } from './types.ts';

/** 본인 확인의 결과. message 는 실패했을 때 화면에 보일 말, code 는 기록에 남길 까닭 */
export interface IdentityVerdict {
  success: boolean;
  code?: string;
  message?: string;
}

export interface IdentityConfig {
  /**
   * 지금 앉아 있는 사람이 본인인지 확인한다. 통과 여부를 돌려준다.
   * 실제 서비스에서는 서버가 검증한 결과여야 한다. 화면에서만 확인하면 스크립트로 건너뛸 수 있다.
   */
  confirm: () => Promise<IdentityVerdict>;
  /** 단추에 적을 말. 기본값은 "본인 확인" */
  label?: string;
  /** 단추 아래에 덧붙일 안내 */
  hint?: string;
}

export interface Lock {
  /** 지금 잠겨 있는지 */
  readonly locked: boolean;
  /** 의심을 알린다. 잠겨 있거나 이번에 잠갔으면 true 를 돌려준다 (그때는 사람 확인을 띄우지 않는다). */
  suspect(suspicion: Suspicion): boolean;
  /** 잠그는 횟수와 본인 확인 수단을 바꾼다. 횟수가 0 이면 끈 것이고 잠금을 푼다. */
  update(limit: number, identity: IdentityConfig | null): void;
  /** 운영자가 풀어 준다. 잠겨 있었으면 true */
  release(): boolean;
  destroy(): void;
}

export interface LockOptions {
  iframe: HTMLIFrameElement;
  instance: InteractiveVideoInstance;
  /** 플레이어를 얼리는 장치. 사람 확인과 함께 쓴다. */
  freeze: Freeze;
  onEvent: (event: LockEvent) => void;
  /** 잠금이 풀린 뒤. 그동안 포인터가 어디로 갔는지 모르므로 위치 기억을 지울 때 쓴다. */
  onRelease?: () => void;
  /**
   * 잠그는 순간에 부른다. 떠 있던 사람 확인을 거두게 하고, 그것이 재생을 멈춰 둔 것이었으면 true 를 돌려받는다.
   */
  takeOver?: () => boolean;
}

const TEXT = {
  title: '수강이 잠겼습니다',
  body: (strikes: number) =>
    `자동 조작으로 의심되는 입력이 ${strikes}회 쌓여 영상을 멈췄습니다. 본인 확인을 마치면 이어서 볼 수 있습니다.`,
  confirm: '본인 확인',
  confirming: '본인 확인을 기다리는 중입니다.',
  failed: '본인 확인을 마치지 못했습니다. 다시 시도해 주세요.',
  missing: '본인 확인 수단이 연결되어 있지 않습니다. 운영자에게 문의해 주세요.',
} as const;

// 창은 iframe 을 감싼 틀(.h5p-iframe-wrapper) 안에 둔다. 전체 화면이 되는 요소가 그 틀이라서,
// 전체 화면이나 창 채우기 중에도 영상 위에 그대로 보인다. 사람 확인 창보다 위에 둔다.
const LOCK_CSS = `
.lms-lock-host:not(.h5p-semi-fullscreen):not(:fullscreen) { position: relative; }
.lms-lock {
  position: absolute; top: 0; right: 0; left: 0; z-index: 31; box-sizing: border-box; min-height: 100%;
  display: flex; align-items: center; justify-content: center; padding: 8px;
  background: rgba(17, 24, 39, 0.92);
}
.lms-lock[hidden] { display: none; }
.lms-lock-card {
  box-sizing: border-box; width: 100%; max-width: 348px;
  padding: 16px 12px; border-radius: 12px; outline: 0;
  background: #fff; color: #111827; font-size: 14px; line-height: 1.5; text-align: center;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
}
.lms-lock-title { margin: 0 0 4px; font-size: 16px; font-weight: 700; }
.lms-lock-body { margin: 0 0 12px; padding: 0 8px; color: #4b5563; font-size: 13px; }
.lms-lock-confirm {
  padding: 9px 20px; border: 0; border-radius: 8px;
  background: #111827; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
}
.lms-lock-confirm:disabled { opacity: 0.55; cursor: default; }
.lms-lock-confirm[hidden] { display: none; }
.lms-lock-hint { margin: 8px 0 0; padding: 0 8px; color: #6b7280; font-size: 12px; }
.lms-lock-hint:empty { display: none; }
.lms-lock-status { margin: 8px 0 0; padding: 0 8px; color: #4b5563; font-size: 13px; }
.lms-lock-status:empty { display: none; }
.lms-lock-status[data-tone="error"] { color: #b91c1c; }
`;

let overlays = 0;

export function attachLock({ iframe, instance, freeze, onEvent, onRelease, takeOver }: LockOptions): Lock {
  const frameDocument = iframe.contentDocument;
  const wrapper = iframe.parentElement;
  if (!frameDocument || !wrapper) {
    return { locked: false, suspect: () => false, update() {}, release: () => false, destroy() {} };
  }
  const hostDocument = iframe.ownerDocument;
  const video = frameDocument.querySelector('video');
  const ledger = createStrikeLedger();
  let identity: IdentityConfig | null = null;
  let detached = false;
  /** 잠글 때 재생 중이었는지. 본인 확인을 통과하면 이어서 재생한다. */
  let resume = false;
  /** 잠글 때의 재생 위치 (초) */
  let lockedAt = 0;
  /** 잠근 시각 (performance.now) */
  let lockedOn = 0;
  /** 본인 확인을 시작할 때마다 올린다. 풀린 뒤에 늦게 오는 결과를 가려낸다. */
  let round = 0;
  let letGo: (() => void) | null = null;

  const cleanups: (() => void)[] = [];

  // ── 화면
  const style = hostDocument.createElement('style');
  style.textContent = LOCK_CSS;
  hostDocument.head.append(style);
  cleanups.push(() => style.remove());
  wrapper.classList.add('lms-lock-host');
  cleanups.push(() => wrapper.classList.remove('lms-lock-host'));

  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
    const node = hostDocument.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  const titleId = `lms-lock-title-${(overlays += 1)}`;
  const overlay = element('div', 'lms-lock');
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', titleId);
  const card = element('div', 'lms-lock-card');
  card.tabIndex = -1;
  const title = element('p', 'lms-lock-title', TEXT.title);
  title.id = titleId;
  const body = element('p', 'lms-lock-body');
  const confirmButton = element('button', 'lms-lock-confirm', TEXT.confirm);
  confirmButton.type = 'button';
  const hint = element('p', 'lms-lock-hint');
  const status = element('p', 'lms-lock-status');
  status.setAttribute('role', 'status');
  card.append(title, body, confirmButton, hint, status);
  overlay.append(card);
  wrapper.append(overlay);
  cleanups.push(() => overlay.remove());

  const setStatus = (text: string, tone: 'info' | 'error' = 'info') => {
    status.textContent = text;
    status.dataset.tone = tone;
  };

  /** 본인 확인 수단에 맞춰 단추와 안내를 다시 그린다. */
  function drawIdentity() {
    confirmButton.textContent = identity?.label ?? TEXT.confirm;
    confirmButton.hidden = identity === null;
    confirmButton.disabled = ledger.phase === 'confirming';
    hint.textContent = identity?.hint ?? '';
    if (identity === null) setStatus(TEXT.missing, 'error');
    else if (status.textContent === TEXT.missing) setStatus('');
  }

  function unlock() {
    round += 1;
    overlay.hidden = true;
    letGo?.();
    letGo = null;
    setStatus('');
    onRelease?.();
  }

  /** 본인 확인 없이 풀린 뒤의 처리. 수강생이 자리에 있는지 모르므로 재생은 잇지 않는다. */
  function released() {
    unlock();
    onEvent({ kind: 'released', at: lockedAt, took: performance.now() - lockedOn, by: 'operator' });
  }

  confirmButton.addEventListener('click', () => {
    const current = identity;
    if (!current || !ledger.confirm()) return;
    const mine = (round += 1);
    confirmButton.disabled = true;
    setStatus(TEXT.confirming);
    current.confirm().then(
      (verdict) => verdict,
      (): IdentityVerdict => ({ success: false, code: 'unavailable' }),
    ).then((verdict) => {
      if (mine !== round || detached) return;
      if (verdict.success) {
        if (!ledger.confirmed()) return;
        unlock();
        onEvent({ kind: 'released', at: lockedAt, took: performance.now() - lockedOn, by: 'identity' });
        if (resume) instance.play();
        return;
      }
      if (!ledger.rejected()) return;
      confirmButton.disabled = false;
      setStatus(verdict.message ?? TEXT.failed, 'error');
      onEvent({ kind: 'failed', at: lockedAt, ...(verdict.code ? { code: verdict.code } : {}) });
    });
  });

  return {
    get locked() {
      return ledger.locked;
    },
    suspect(suspicion) {
      if (detached) return false;
      if (ledger.locked) return true;
      if (!ledger.strike(suspicion.kind)) return false;
      const playing = video ? !video.paused : false;
      // 사람 확인이 떠 있었으면 거두고, 그것이 멈춰 둔 재생을 이어받는다.
      const inherited = takeOver?.() ?? false;
      resume = playing || inherited;
      lockedAt = suspicion.at;
      lockedOn = performance.now();
      if (playing) instance.pause();
      letGo ??= freeze.hold();
      body.textContent = TEXT.body(ledger.strikes);
      setStatus('');
      drawIdentity();
      overlay.hidden = false;
      (identity ? confirmButton : card).focus({ preventScroll: true });
      onEvent({ kind: 'locked', at: lockedAt, strikes: ledger.strikes, cause: suspicion.kind });
      return true;
    },
    update(limit, next) {
      identity = next;
      // 정책에서 끈 것도 운영자가 푼 것이다.
      if (ledger.setLimit(limit)) released();
      else if (ledger.locked) drawIdentity();
    },
    release() {
      if (!ledger.release()) return false;
      released();
      return true;
    },
    destroy() {
      detached = true;
      round += 1;
      letGo?.();
      letGo = null;
      for (const cleanup of cleanups.reverse()) cleanup();
    },
  };
}
