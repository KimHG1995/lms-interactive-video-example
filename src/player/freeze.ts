// 플레이어를 얼린다. 사람 확인(challengeOverlay.ts)과 의심 누적 잠금(lockOverlay.ts)이 함께 쓴다.
//
// 얼어 있는 동안 하는 일
//   1. 누가 영상을 재생시키면 다시 멈춘다.
//   2. iframe 을 inert 로 만들어 사람의 입력이 닿지 않게 한다.
//   3. iframe 안에 직접 보내는 클릭과 키 입력(스크립트가 만든 것)은 캡처 단계에서 삼킨다.
//      얼리게 만든 바로 그 클릭도 여기서 삼켜지므로, 의심스러운 클릭은 효과를 내지 못한다.
// 붙잡은 쪽이 하나라도 남아 있으면 얼어 있다.
//
// 의심 감시(suspicionWatch.ts)보다 뒤에 붙여야 한다. 같은 문서에 건 리스너는 건 순서대로 불리므로,
// 감시가 먼저 보고 기록한 다음에 여기서 삼킨다.
import type { InteractiveVideoInstance } from './types.ts';

/** 얼린 동안 iframe 안에서 삼킬 입력 */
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

export interface Freeze {
  readonly frozen: boolean;
  /** 얼린다. 돌려준 함수를 부르면 이 붙잡음을 놓는다. 여러 번 불러도 한 번만 놓는다. */
  hold(): () => void;
  destroy(): void;
}

export function attachFreeze(iframe: HTMLIFrameElement, instance: InteractiveVideoInstance): Freeze {
  const frameDocument = iframe.contentDocument;
  let holds = 0;
  const cleanups: (() => void)[] = [];

  if (frameDocument) {
    const swallow = (event: Event) => {
      if (holds === 0) return;
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    for (const type of SWALLOWED) {
      frameDocument.addEventListener(type, swallow, { capture: true, passive: false });
      cleanups.push(() => frameDocument.removeEventListener(type, swallow, { capture: true }));
    }
    const video = frameDocument.querySelector('video');
    if (video) {
      // 재생이 실제로 시작된 뒤에 멈춰야 play() 가 거부되지 않는다.
      const stop = () => {
        if (holds > 0) instance.pause();
      };
      video.addEventListener('playing', stop);
      cleanups.push(() => video.removeEventListener('playing', stop));
    }
  }

  return {
    get frozen() {
      return holds > 0;
    },
    hold() {
      holds += 1;
      iframe.inert = true;
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        holds = Math.max(0, holds - 1);
        if (holds === 0) iframe.inert = false;
      };
    },
    destroy() {
      holds = 0;
      iframe.inert = false;
      for (const cleanup of cleanups.reverse()) cleanup();
    },
  };
}
