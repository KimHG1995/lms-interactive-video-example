// 플레이어 안의 입력을 지켜보다가 자동 조작으로 의심되는 것을 알린다 (정책의 detectAutomation).
// 판단은 suspicion.ts 와 typing.ts 가 하고, 여기서는 iframe 안팎의 이벤트와 문항 상태를 거기에 전한다.
// 포인터 위치와 사용자 입력은 바깥 화면에서도 따라간다. 플레이어 밖을 누르다 들어오는 좌표 클릭을 놓치지 않고,
// 바깥 화면의 단추로 시작한 재생을 입력 없는 재생으로 잘못 짚지 않으려는 것이다.
import { GRADED_VERBS } from './answerGate.ts';
import { createSuspicionTracker, environmentFindings } from './suspicion.ts';
import type { InteractiveVideoInstance, Suspicion } from './types.ts';
import { createTypingTracker } from './typing.ts';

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
  /**
   * 컴포넌트가 사용자를 대신해 곧 재생을 시작함 (사람 확인이나 본인 확인을 마친 뒤, jumpTo).
   * 그 재생을 입력 없는 재생으로 짚지 않게 한다.
   */
  acknowledge(): void;
  destroy(): void;
}

/** 그래픽 장치 이름. 화면 없는 서버의 브라우저는 소프트웨어로 그린다고 알려 준다. */
function readRenderer(document: Document): string | null {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return null;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    return typeof name === 'string' ? name : null;
  } catch {
    return null;
  }
}

/**
 * 손으로 누르는 자판을 쓰는 기기인지. 터치 화면이 있거나 주된 포인터가 손가락이면 화면 자판을 쓸 수 있다.
 * 알 수 없으면 아닌 것으로 쳐서, 입력의 모양과 키 간격은 보지 않는다.
 */
function hasPhysicalKeyboard(window: Window): boolean {
  try {
    return window.navigator.maxTouchPoints === 0 && !window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/** 글을 적는 칸. 빈칸 채우기의 빈칸이 여기에 든다 */
const TEXT_FIELDS = 'input[type="text"], input:not([type]), textarea';
type TextField = HTMLInputElement | HTMLTextAreaElement;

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
  if (!frameDocument || !frameWindow) return { update() {}, forgetPointer() {}, acknowledge() {}, destroy() {} };
  const hostDocument = iframe.ownerDocument;
  const video = frameDocument.querySelector('video');
  const tracker = createSuspicionTracker();
  const typing = createTypingTracker({ physicalKeyboard: hasPhysicalKeyboard(frameWindow) });
  const now = () => frameWindow.performance.now();
  let enabled = false;
  let detached = false;
  let environmentReported = false;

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
  const follow = (event: Event) => {
    const { screenX, screenY } = event as PointerEvent;
    tracker.move({ x: screenX, y: screenY });
  };
  const noteInput = (event: Event) => {
    if (event.isTrusted) tracker.input(now());
  };
  // 좌표는 모니터 기준(screenX, screenY)이라 바깥 화면과 iframe 안이 한 줄로 이어진다.
  listen(frameDocument, 'pointermove', follow);
  listen(hostDocument, 'pointermove', follow);
  listen(frameDocument, 'pointerdown', (event) => {
    pointerType = (event as PointerEvent).pointerType;
    noteInput(event);
  });
  listen(frameDocument, 'keydown', noteInput);
  listen(hostDocument, 'pointerdown', noteInput);
  listen(hostDocument, 'keydown', noteInput);
  // 바깥 화면에서 마우스로 누른 자리도 포인터가 있던 곳으로 적어 둔다. 판단은 플레이어 안의 클릭만 한다.
  listen(hostDocument, 'click', (event) => {
    const click = event as PointerEvent;
    if (click.isTrusted && click.detail > 0 && (click.pointerType ?? 'mouse') === 'mouse') follow(click);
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
  // 포인터가 문서 밖으로 나가거나 창이 가려지면 그동안 어디로 갔는지 알 수 없다.
  // pointerleave 는 번지지 않지만, 캡처 단계로 들으면 안쪽 요소를 떠날 때마다 불린다. 문서 전체를 떠날 때만 본다.
  // 플레이어에서 바깥 화면으로 나간 것이면 곧 바깥 화면의 움직임이 이어져 위치를 다시 알게 된다.
  for (const root of [frameDocument.documentElement, hostDocument.documentElement]) {
    listen(root, 'pointerleave', (event) => {
      if (event.target === root) tracker.leave();
    });
  }
  listen(hostDocument, 'visibilitychange', () => {
    tracker.leave();
    typing.release();
  });

  // ── 글을 적는 문항 (빈칸 채우기)
  // iframe 안의 요소는 바깥 창의 HTMLInputElement 가 아니라서 선택자로 가린다.
  const asTextField = (target: EventTarget | null): TextField | null => {
    const element = target as Element | null;
    return element && typeof element.matches === 'function' && element.matches(TEXT_FIELDS)
      ? (element as TextField)
      : null;
  };
  const textFields = () => Array.from(frameDocument.querySelectorAll<TextField>(TEXT_FIELDS));
  /** 빈칸의 글이 이벤트 없이 바뀌었는지 맞춰 본다. */
  const settle = (field: TextField) => {
    const finding = typing.settle(field, field.value);
    if (finding) report(finding);
  };
  const settleAll = () => textFields().forEach(settle);
  /** 문항이 보일 때 빈칸에 이미 든 글(이어 풀기로 되살린 답)은 기준으로 삼는다. */
  const seeAll = () => textFields().forEach((field) => typing.seen(field, field.value));

  listen(frameDocument, 'input', (event) => {
    const field = asTextField(event.target);
    if (!field) return;
    const input = event as InputEvent;
    const finding = typing.input(field, {
      trusted: input.isTrusted,
      inputType: input.inputType ?? '',
      data: input.data ?? '',
      composing: Boolean(input.isComposing),
      value: field.value,
    });
    if (finding) report(finding);
  });
  // 스크립트가 value 를 직접 넣으면 이벤트가 나지 않는다. 그래서 채점으로 이어질 수 있는 입력(누름, 키)이
  // 문항에 닿기 전에 빈칸마다 맞춰 본다. 빈칸 채우기는 채점하며 글을 스스로 다듬어 쓰므로 그보다 먼저 봐야 한다.
  listen(frameDocument, 'click', settleAll);
  listen(frameDocument, 'focusin', (event) => {
    const field = asTextField(event.target);
    if (field) settle(field);
  });
  listen(frameDocument, 'keydown', (event) => {
    settleAll();
    const key = event as KeyboardEvent;
    if (!key.isTrusted) return;
    // 처리한 시각이 아니라 이벤트가 생긴 시각으로 간격을 잰다. 화면이 밀려 이벤트가 몰려 와도 간격이 뭉치지 않는다.
    const finding = typing.keyDown({ key: key.code || key.key, repeat: key.repeat }, key.timeStamp);
    if (finding) report(finding);
  });
  listen(frameDocument, 'keyup', (event) => {
    const key = event as KeyboardEvent;
    if (key.isTrusted) typing.keyUp(key.code || key.key);
  });
  // 창을 떠난 동안 뗀 키는 알 수 없다.
  listen(frameWindow, 'blur', () => typing.release());

  // ── 재생
  if (video) {
    listen(video, 'play', () => {
      const kind = tracker.played(now());
      if (kind) report({ kind });
    });
  }
  // 키보드의 재생 키나 브라우저의 미디어 조작 단추로 재생하면 페이지에는 입력 이벤트가 오지 않는다.
  // 그 조작을 직접 받아서 사용자 입력으로 적어 둔다. 켜 둔 동안에만 받는다.
  const media = frameWindow.navigator.mediaSession as MediaSession | undefined;
  const handleMedia = (action: 'play' | 'pause', handler: (() => void) | null) => {
    try {
      media?.setActionHandler(action, handler);
    } catch {
      // 이 조작을 지원하지 않는 브라우저면 그대로 둔다.
    }
  };
  const takeMediaKeys = (on: boolean) => {
    handleMedia('play', on ? () => (tracker.input(now()), instance.play()) : null);
    handleMedia('pause', on ? () => (tracker.input(now()), instance.pause()) : null);
  };
  cleanups.push(() => takeMediaKeys(false));

  // ── 문제를 본 시각과 채점한 시각
  // 단추로 여는 문항은 대화상자가 열린 때, 영상 위에 펼쳐지는 문항은 나타난 때부터 읽을 수 있다.
  // H5P 의 off() 는 iframe 밖에서 만든 함수를 받지 못하므로(instanceof Function) 떼는 대신 끈다.
  let dialogOpenedAt: number | undefined;
  instance.dnb?.dialog?.on?.('open', () => {
    dialogOpenedAt = now();
    seeAll();
  });
  (instance.interactions ?? []).forEach((interaction, index) => {
    if (!interaction.isAnswerable()) return;
    const id = String(index);
    let displayedAt: number | undefined;
    interaction.on('display', () => {
      displayedAt = now();
      seeAll();
    });
    interaction.on('xAPI', (event) => {
      if (detached || !GRADED_VERBS.includes(event.getVerb())) return;
      const shown = interaction.isButton() ? dialogOpenedAt : displayedAt;
      // 스크립트가 문항의 채점을 직접 부르면 누름도 키도 없다. 여기서 한 번 더 맞춰 본다.
      settleAll();
      if (shown === undefined) return;
      tracker.questionShown(id, shown);
      for (const finding of tracker.answered(id, now())) report(finding);
    });
  });

  return {
    update(next) {
      if (next !== enabled) takeMediaKeys(next);
      enabled = next;
      // 자동화 도구가 조종하는 브라우저는 스스로 그렇다고 밝힌다. 켤 때 한 번만 알린다.
      if (enabled && !environmentReported) {
        environmentReported = true;
        const renderer = readRenderer(hostDocument);
        const findings = environmentFindings({
          webdriver: Boolean(frameWindow.navigator.webdriver || window.navigator.webdriver),
          userAgent: frameWindow.navigator.userAgent,
          renderer,
        });
        for (const kind of findings) report(kind === 'software-gpu' && renderer ? { kind, note: renderer } : { kind });
      }
    },
    forgetPointer() {
      tracker.leave();
      typing.release();
    },
    acknowledge() {
      tracker.input(now());
    },
    destroy() {
      detached = true;
      for (const cleanup of cleanups) cleanup();
    },
  };
}
