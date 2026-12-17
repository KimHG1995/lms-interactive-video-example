// 정책(PlayerPolicy)을 돌고 있는 H5P Interactive Video 에 적용한다.
// 플레이어를 다시 만들지 않고 재생 중에 바꿀 수 있게, 세 군데를 함께 건드린다.
//   1. H5P 인스턴스: preventSkippingMode 와 탐색 막대(jQuery UI 슬라이더), 문항의 채점 여부
//   2. iframe 안의 CSS: 숨길 버튼과 배속 항목
//   3. <video> 요소: 화면 조작을 우회한 탐색, 배속 변경, 문제 건너뛰기를 되돌린다 (seekGuard, answerGate)
import { GATE_SLACK, pendingItem } from './answerGate.ts';
import { type PlayerPolicy, hiddenRates, skippingModeOf } from './policy.ts';
import { createSeekGuard } from './seekGuard.ts';
import type { BlockedAttempt, H5PInteraction, InteractiveVideoInstance, Progress } from './types.ts';
import { type WatchRange, addRanges, summarizeWatch } from './watchLog.ts';

// body 의 data-lms-* 속성에 따라 조작 막대의 버튼을 감춘다.
// 버튼은 영상이 준비되거나 자막이 실린 뒤에야 생기기도 해서, 요소를 직접 건드리지 않고 CSS 로 둔다.
const POLICY_CSS = `
body[data-lms-seek="locked"] .h5p-controls .h5p-slider { cursor: default; }
body[data-lms-seek="locked"] .h5p-controls .h5p-slider .ui-slider-handle { display: none; }
body[data-lms-seek="locked"] .h5p-controls .h5p-rewind10,
body[data-lms-seek="locked"] .h5p-controls .h5p-bookmarks,
body[data-lms-seek="locked"] .h5p-controls .h5p-chooser.h5p-bookmarks,
body[data-lms-seek="locked"] .h5p-bookmark { display: none !important; }
body[data-lms-speed="off"] .h5p-playbackRate { display: none !important; }
body[data-lms-captions="off"] .h5p-captions { display: none !important; }
body[data-lms-fullscreen="off"] .h5p-controls .h5p-fullscreen,
body[data-lms-fullscreen="off"] .h5p-enable-fullscreen { display: none !important; }
/* 채점 뒤에 나오는 "다시 시도", "해답 보기" 버튼 (H5P.Question 을 쓰는 문항 유형 공통) */
body[data-lms-retry="off"] .h5p-question-try-again { display: none !important; }
body[data-lms-solutions="off"] .h5p-question-show-solution { display: none !important; }
/* 창 채우기(semi fullscreen)일 때 영상 위아래 여백을 흰색 대신 검정으로 */
.h5p-container.h5p-semi-fullscreen { background-color: #000; }
/* 막은 조작을 영상 위쪽에 잠깐 알린다. 탐색 막대 위는 자막에 가려서 쓰지 않는다. */
.lms-notice {
  position: absolute; top: 14px; left: 50%; z-index: 30; transform: translateX(-50%);
  max-width: calc(100% - 28px); padding: 8px 14px; border-radius: 8px;
  background: rgba(0, 0, 0, 0.85); color: #fff; font-size: 14px; line-height: 1.4; text-align: center;
  opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 0.2s, visibility 0s 0.2s;
}
.lms-notice.lms-show { opacity: 1; visibility: visible; transition: opacity 0.2s; }
`;

/** 풀지 않은 문제를 두고 재생하거나 지나치려 할 때 영상 위에 띄우는 문구 */
const ANSWER_FIRST = '문제를 풀어야 재생할 수 있습니다.';
const GRADED_VERBS = ['answered', 'completed'];

export interface PolicyController {
  update(policy: PlayerPolicy): void;
  destroy(): void;
}

export interface PolicyControllerOptions {
  iframe: HTMLIFrameElement;
  instance: InteractiveVideoInstance;
  policy: PlayerPolicy;
  onProgress?: (progress: Progress) => void;
  onBlocked?: (attempt: BlockedAttempt) => void;
}

export function attachPolicyController(options: PolicyControllerOptions): PolicyController {
  const { iframe, instance, onProgress, onBlocked } = options;
  const frameDocument = iframe.contentDocument;
  if (!frameDocument) throw new Error('H5P iframe 의 문서에 접근할 수 없습니다.');
  const hostDocument = iframe.ownerDocument;
  // HTML5 영상일 때만 있다. 유튜브 같은 외부 재생기는 요소를 직접 볼 수 없어 3번 검사가 빠진다.
  const video = frameDocument.querySelector('video');
  const guard = createSeekGuard(options.policy.seek);
  let policy = options.policy;
  const cleanups: (() => void)[] = [];
  const listen = <T extends EventTarget>(target: T, type: string, listener: EventListener) => {
    target.addEventListener(type, listener);
    cleanups.push(() => target.removeEventListener(type, listener));
  };

  const style = frameDocument.createElement('style');
  frameDocument.head.append(style);
  cleanups.push(() => style.remove());

  // ── H5P 가 스스로 하는 이동은 미리 알려 둔다.
  // Interactive Video 는 자기 검사(isSkippingProhibited)를 통과했거나 강제(force)인 이동만
  // video.seek 으로 넘기므로, 여기를 지나온 이동은 허용된 것이다.
  const seekVideo = instance.video.seek;
  instance.video.seek = (time: number) => {
    const duration = video && Number.isFinite(video.duration) ? video.duration : time;
    guard.expect(Math.min(Math.max(time, 0), duration), performance.now());
    seekVideo.call(instance.video, time);
  };
  cleanups.push(() => {
    instance.video.seek = seekVideo;
  });

  // ── <video> 요소 감시
  if (video) {
    // 실제로 재생한 구간. 브라우저가 적어 두는 video.played 를 모은다. 건너뛴 사이는 들어가지 않는다.
    // 영상 소스가 바뀌면 played 가 비워지므로 그때그때 합쳐서 따로 들고 있는다.
    let watched: WatchRange[] = [];
    let lastReport = '';
    const report = () => {
      const played: WatchRange[] = [];
      for (let index = 0; index < video.played.length; index += 1) {
        played.push([video.played.start(index), video.played.end(index)]);
      }
      watched = addRanges(watched, played);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const summary = summarizeWatch(watched, duration);
      // 1초에 한 번쯤만 알린다.
      const key = [video.currentTime, guard.maxWatched, summary.watchedSeconds].map(Math.floor).join(' ');
      if (key === lastReport) return;
      lastReport = key;
      onProgress?.({ currentTime: video.currentTime, maxReached: guard.maxWatched, duration, ...summary });
    };

    listen(video, 'timeupdate', () => {
      // 풀지 않은 문제를 지나친 위치는 "본 곳"으로 세지 않는다.
      if (!video.seeking && !enforceAnswerGate()) guard.onTimeUpdate(video.currentTime);
      report();
    });
    listen(video, 'ended', () => {
      // 마지막 문항을 풀지 않고 끝까지 간 경우도 붙잡는다.
      if (!enforceAnswerGate()) guard.onEnded();
    });
    listen(video, 'seeking', () => {
      const target = video.currentTime;
      const back = guard.onSeek(target, performance.now());
      if (back === null) return;
      video.currentTime = back;
      // 그 사이에 H5P 가 막힌 위치를 "본 곳"으로 적어 두었을 수 있다.
      if (instance.maxTimeReached > guard.maxWatched) instance.maxTimeReached = guard.maxWatched;
      onBlocked?.({ kind: 'seek', from: back, to: target, direct: true });
    });
    listen(video, 'ratechange', () => {
      if (video.playbackRate <= policy.maxSpeed) return;
      const attempted = video.playbackRate;
      instance.video.setPlaybackRate(policy.maxSpeed);
      onBlocked?.({ kind: 'speed', from: policy.maxSpeed, to: attempted });
    });
    // 자막을 끈 정책인데 플레이어가 뒤늦게 기본 자막을 켜는 경우를 잡는다.
    listen(video.textTracks, 'change', () => {
      if (!policy.captions) hideCaptions();
    });
  }

  // ── 문제를 풀어야 진행: 채점된 문항을 적어 두고, 풀지 않은 문항이 나오면 풀 때까지 재생을 붙잡는다.
  const answered = new Set<H5PInteraction>();
  // H5P 의 off() 는 iframe 쪽 Function 으로 instanceof 검사를 해서, 바깥 창에서 만든 함수를 넘기면 오류를 낸다.
  // 그래서 리스너를 떼지 않고, 제어기를 뗀 뒤에는 아무 일도 하지 않게 둔다. 리스너는 인스턴스와 함께 사라진다.
  let detached = false;
  cleanups.push(() => {
    detached = true;
  });
  for (const interaction of instance.interactions ?? []) {
    if (!interaction.isAnswerable()) continue;
    if (GRADED_VERBS.includes(interaction.getLastXAPIVerb() ?? '')) answered.add(interaction);
    // 다시 풀려고 답을 고치면 마지막 동사가 interacted 로 바뀌므로, 채점된 순간을 따로 적는다.
    interaction.on('xAPI', (event) => {
      if (!detached && GRADED_VERBS.includes(event.getVerb())) answered.add(interaction);
    });
  }
  // ── 영상 위 알림
  let notice: HTMLElement | null = null;
  let noticeTimer = 0;
  function showNotice(text: string) {
    const host = frameDocument!.querySelector('.h5p-interactive-video');
    if (!host) return;
    if (!notice) {
      notice = frameDocument!.createElement('div');
      notice.className = 'lms-notice';
      notice.setAttribute('role', 'status');
      host.append(notice);
    }
    notice.textContent = text;
    notice.classList.add('lms-show');
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => notice?.classList.remove('lms-show'), 2500);
  }
  cleanups.push(() => {
    window.clearTimeout(noticeTimer);
    notice?.remove();
  });

  /** 마지막으로 알린 붙잡기. 건너뛴 뒤 이어지는 재생처럼 한 번의 조작이 두 번 기록되지 않게 한다. */
  let lastHold = { from: -1, at: 0 };
  /**
   * 풀지 않은 문제가 나와 있으면 재생을 붙잡고, 지나쳤으면 그 문제로 되돌린다.
   * playRequested 는 수강자가 재생을 누른 경우다. 지나친 위치를 되돌렸으면 true 를 돌려준다.
   */
  function enforceAnswerGate(playRequested = false): boolean {
    if (!video || !policy.requireAnswer) return false;
    const items = (instance.interactions ?? [])
      .filter((interaction) => interaction.isAnswerable())
      .map((interaction) => ({ from: interaction.getDuration().from, answered: answered.has(interaction) }));
    const pending = pendingItem(items, video.currentTime, GATE_SLACK * Math.max(1, video.playbackRate));
    if (!pending) return false;
    const { item, passed } = pending;
    const attempted = video.currentTime;
    if (!video.paused) instance.pause();
    // 문항이 막 나온 자리에 멈춰 있는 것은 정상이다. 재생을 누르거나 지나쳤을 때만 알리고 기록한다.
    if (!passed && !playRequested) return false;
    if (passed) {
      // 문항이 나오는 시각으로 되돌린다. 막힌 방향의 이동이라 강제로 옮긴다.
      instance.seek(item.from, { force: true });
      // 멈춰 있을 때는 H5P 가 문항 표시를 스스로 갱신하지 않아서, 옮긴 시각에 맞춰 다시 그리게 한다.
      instance.timeUpdate?.(item.from, true);
      instance.maxTimeReached = Math.min(instance.maxTimeReached, Math.max(guard.maxWatched, item.from));
    }
    showNotice(ANSWER_FIRST);
    const now = Date.now();
    if (lastHold.from !== item.from || now - lastHold.at > 1000) {
      onBlocked?.({ kind: 'answer', from: item.from, to: attempted });
    }
    lastHold = { from: item.from, at: now };
    return passed;
  }
  if (video) {
    // 문제가 나와 있을 때 재생을 누르면 바로 다시 멈춘다. 재생이 실제로 시작된 뒤(playing)에 멈춰야
    // play() 가 거부되지 않는다. 버퍼링 뒤의 playing 과 구분하려고 play 를 먼저 적어 둔다.
    let playRequested = false;
    listen(video, 'play', () => {
      playRequested = true;
    });
    listen(video, 'playing', () => {
      if (!playRequested) return;
      playRequested = false;
      enforceAnswerGate(true);
    });
  }

  // ── 플레이어 위의 오른쪽 버튼 메뉴. 영상 화면 위는 H5P 가 늘 막고, 여기서는 조작 막대와 문항 창까지 막는다.
  listen(frameDocument, 'contextmenu', (event) => {
    if (!policy.contextMenu) event.preventDefault();
  });

  let captionTrack = -1;
  function hideCaptions() {
    if (!video) return;
    for (const [index, track] of Array.from(video.textTracks).entries()) {
      if (track.mode !== 'showing') continue;
      captionTrack = index;
      track.mode = 'disabled';
    }
  }
  function restoreCaptions() {
    const track = video?.textTracks[captionTrack];
    if (track) track.mode = 'showing';
    captionTrack = -1;
  }

  // ── 화면 조작으로 막힌 이동도 기록한다.
  // H5P 는 막힌 위치로 가려 할 때(탐색 막대, 책갈피, 타임라인의 문항 점) 이 안내를 띄우므로 여기서 한꺼번에 잡는다.
  const showSkippingMessage = instance.showPreventSkippingMessage;
  if (showSkippingMessage) {
    instance.showPreventSkippingMessage = (position, message) => {
      // H5P 가 position 을 고쳐 쓰므로 먼저 읽어 둔다. x 는 막대 왼쪽 끝에서 잰 거리다.
      const x = position?.x ?? 0;
      showSkippingMessage.call(instance, position, message);
      const width = instance.controls?.$slider?.get(0)?.offsetWidth ?? 0;
      const duration = video && Number.isFinite(video.duration) ? video.duration : 0;
      if (!video || !width || !duration) return;
      const to = Math.min(Math.max((x / width) * duration, 0), duration);
      onBlocked?.({ kind: 'seek', from: video.currentTime, to, direct: false });
    };
    cleanups.push(() => {
      // 인스턴스에 얹은 것을 지우면 원래 메서드(prototype)가 다시 보인다.
      delete instance.showPreventSkippingMessage;
    });
  }
  /**
   * H5P 는 이 안내를 처음 띄울 때의 문구로 만들어 두고 계속 재사용하며, 화면 읽기용 사본을 탐색 막대에 남긴다.
   * 탐색 방식이 바뀌면 없애서, 풀린 뒤에 "건너뛰기가 꺼져 있습니다" 가 남지 않고 다음에는 맞는 문구로 새로 만들게 한다.
   */
  function resetSkippingMessage() {
    frameDocument!.defaultView?.clearTimeout(instance.preventSkippingWarningTimeout);
    instance.preventSkippingWarningTimeout = undefined;
    for (const element of frameDocument!.querySelectorAll('.h5p-prevent-skipping-message')) element.remove();
    instance.$preventSkippingMessageTextA11y?.remove();
    instance.$preventSkippingMessage = undefined;
    instance.$preventSkippingMessageText = undefined;
    instance.$preventSkippingMessageTextA11y = undefined;
  }

  // ── 잠긴 탐색 막대를 누르면 H5P 의 안내 문구("구간 이동이 꺼져 있습니다")를 띄운다.
  const sliderParent = instance.controls?.$slider?.get(0)?.parentElement;
  if (sliderParent) {
    listen(sliderParent, 'click', (event) => {
      if (policy.seek !== 'locked') return;
      const x = (event as MouseEvent).clientX - sliderParent.getBoundingClientRect().left;
      instance.showPreventSkippingMessage?.({ x, y: -13 });
    });
  }

  // ── 다른 탭으로 가면 멈춘다.
  listen(hostDocument, 'visibilitychange', () => {
    if (policy.pauseWhenHidden && hostDocument.hidden) instance.pause();
  });

  function update(next: PlayerPolicy) {
    const captionsChanged = next.captions !== policy.captions;
    if (next.seek !== policy.seek) resetSkippingMessage();
    policy = next;

    guard.setMode(next.seek);
    instance.preventSkippingMode = skippingModeOf(next.seek);
    instance.controls?.$slider?.slider(next.seek === 'locked' ? 'disable' : 'enable');

    const flags = frameDocument!.body.dataset;
    flags.lmsSeek = next.seek;
    flags.lmsSpeed = next.maxSpeed > 1 ? 'on' : 'off';
    flags.lmsCaptions = next.captions ? 'on' : 'off';
    flags.lmsFullscreen = next.fullscreen ? 'on' : 'off';
    flags.lmsRetry = next.retry ? 'on' : 'off';
    flags.lmsSolutions = next.solutions ? 'on' : 'off';

    const rates = instance.video.getPlaybackRates?.() ?? [];
    style.textContent =
      POLICY_CSS +
      hiddenRates(rates, next.maxSpeed)
        .map((rate) => `.h5p-chooser li[playback-rate="${rate}"] { display: none !important; }`)
        .join('\n');

    if (video && video.playbackRate > next.maxSpeed) instance.video.setPlaybackRate(next.maxSpeed);
    if (!next.captions) hideCaptions();
    else if (captionsChanged) restoreCaptions();

    // 이미 지나친 미응답 문항이 있으면 켜는 순간 그 문항으로 돌아간다.
    enforceAnswerGate();
  }

  update(options.policy);

  return {
    update,
    destroy() {
      for (const cleanup of cleanups.reverse()) cleanup();
      const flags = frameDocument.body.dataset;
      delete flags.lmsSeek;
      delete flags.lmsSpeed;
      delete flags.lmsCaptions;
      delete flags.lmsFullscreen;
      delete flags.lmsRetry;
      delete flags.lmsSolutions;
    },
  };
}
