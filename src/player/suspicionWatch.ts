// 플레이어 안의 입력을 지켜보다가 자동 조작으로 의심되는 것을 알린다 (정책의 detectAutomation).
// 판단은 suspicion.ts 가 하고, 여기서는 iframe 안의 이벤트와 문항 상태를 거기에 전한다.
import { GRADED_VERBS } from './answerGate.ts';
import { createSuspicionTracker } from './suspicion.ts';
import type { InteractiveVideoInstance, Suspicion } from './types.ts';

let internalClicks = 0;

/**
 * 컴포넌트가 스스로 누르는 클릭 (예: 화면이 바뀐 뒤 문항을 다시 여는 것).
 * 스크립트가 만든 클릭이지만 사용자와 무관하므로 의심 기록에서 뺀다.
 */
export function clickInternally(element: HTMLElement): void {
  internalClicks += 1;
  try {
    element.click();
  } finally {
    internalClicks -= 1;
  }
}

export interface SuspicionWatch {
  /** 기록을 켜고 끈다. 꺼 둔 동안에도 포인터 위치는 따라가서, 켠 직후의 첫 클릭을 잘못 짚지 않는다. */
  update(enabled: boolean): void;
  /** 포인터가 어디 있는지 모르게 됨 (예: 플레이어를 덮는 창이 떴다 사라짐). 다음 클릭을 건너뛴 것으로 잘못 짚지 않게 한다. */
  forgetPointer(): void;
  destroy(): void;
}

export interface SuspicionWatchOptions {
  iframe: HTMLIFrameElement;
  instance: InteractiveVideoInstance;
  onSuspicion: (suspicion: Suspicion) => void;
}

/** 누른 대상을 사람이 알아볼 짧은 말로 */
function describeTarget(target: EventTarget | null): string {
  // iframe 안의 요소는 바깥 창의 Element 가 아니라서 instanceof 로 가릴 수 없다.
  const element = target as Element | null;
  if (!element || typeof element.closest !== 'function') return '';
  const named = element.closest('[aria-label], [title], button, [role="button"], [role="radio"], label, li') ?? element;
  const label = named.getAttribute('aria-label') || named.getAttribute('title') || named.textContent || '';
  return label.replace(/\s+/g, ' ').trim().slice(0, 24);
}

export function attachSuspicionWatch({ iframe, instance, onSuspicion }: SuspicionWatchOptions): SuspicionWatch {
  const frameDocument = iframe.contentDocument;
  const frameWindow = iframe.contentWindow;
  if (!frameDocument || !frameWindow) return { update() {}, forgetPointer() {}, destroy() {} };
  const hostDocument = iframe.ownerDocument;
  const video = frameDocument.querySelector('video');
  const tracker = createSuspicionTracker();
  const now = () => frameWindow.performance.now();
  let enabled = false;
  let detached = false;
  let webdriverReported = false;

  const report = (suspicion: Omit<Suspicion, 'at'>) => {
    if (enabled && !detached) onSuspicion({ ...suspicion, at: video?.currentTime ?? 0 });
  };

  const cleanups: (() => void)[] = [];
  const listen = (target: EventTarget, type: string, listener: (event: Event) => void) => {
    target.addEventListener(type, listener, true);
    cleanups.push(() => target.removeEventListener(type, listener, true));
  };

  // ── 포인터와 클릭
  // Safari 는 클릭 이벤트에 pointerType 이 없을 수 있어, 바로 앞의 pointerdown 에서 본 값을 쓴다.
  let pointerType = '';
  listen(frameDocument, 'pointermove', (event) => {
    const { screenX, screenY } = event as PointerEvent;
    tracker.move({ x: screenX, y: screenY });
  });
  listen(frameDocument, 'pointerdown', (event) => {
    pointerType = (event as PointerEvent).pointerType;
    if (event.isTrusted) tracker.input(now());
  });
  listen(frameDocument, 'keydown', (event) => {
    if (event.isTrusted) tracker.input(now());
  });
  listen(frameDocument, 'click', (event) => {
    if (!event.isTrusted && internalClicks > 0) return;
    const click = event as PointerEvent;
    const kind = tracker.click(
      {
        x: click.screenX,
        y: click.screenY,
        trusted: click.isTrusted,
        // 키보드로 누른 클릭은 detail 이 0 이다. 그때는 앞선 pointerdown 의 값을 쓰지 않는다.
        pointerType: click.pointerType ?? (click.detail > 0 ? pointerType : ''),
        detail: click.detail,
      },
      now(),
    );
    if (kind) report({ kind, target: describeTarget(event.target) });
  });
  // 포인터가 플레이어 밖으로 나가거나 창이 가려지면 그동안 어디로 갔는지 알 수 없다.
  // pointerleave 는 번지지 않지만, 캡처 단계로 들으면 안쪽 요소를 떠날 때마다 불린다. 문서 전체를 떠날 때만 본다.
  listen(frameDocument.documentElement, 'pointerleave', (event) => {
    if (event.target === frameDocument.documentElement) tracker.leave();
  });
  listen(hostDocument, 'visibilitychange', () => tracker.leave());

  // ── 문제를 본 시각과 채점한 시각
  // 단추로 여는 문항은 대화상자가 열린 때, 영상 위에 펼쳐지는 문항은 나타난 때부터 읽을 수 있다.
  // H5P 의 off() 는 iframe 밖에서 만든 함수를 받지 못하므로(instanceof Function) 떼는 대신 끈다.
  let dialogOpenedAt: number | undefined;
  instance.dnb?.dialog?.on?.('open', () => {
    dialogOpenedAt = now();
  });
  (instance.interactions ?? []).forEach((interaction, index) => {
    if (!interaction.isAnswerable()) return;
    const id = String(index);
    let displayedAt: number | undefined;
    interaction.on('display', () => {
      displayedAt = now();
    });
    interaction.on('xAPI', (event) => {
      if (detached || !GRADED_VERBS.includes(event.getVerb())) return;
      const shown = interaction.isButton() ? dialogOpenedAt : displayedAt;
      if (shown === undefined) return;
      tracker.questionShown(id, shown);
      for (const finding of tracker.answered(id, now())) report(finding);
    });
  });

  return {
    update(next) {
      enabled = next;
      // 자동화 도구가 조종하는 브라우저는 스스로 그렇다고 밝힌다. 켤 때 한 번만 알린다.
      if (enabled && !webdriverReported && (frameWindow.navigator.webdriver || window.navigator.webdriver)) {
        webdriverReported = true;
        report({ kind: 'webdriver' });
      }
    },
    forgetPointer() {
      tracker.leave();
    },
    destroy() {
      detached = true;
      for (const cleanup of cleanups) cleanup();
    },
  };
}
