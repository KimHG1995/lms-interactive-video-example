// 정책(PlayerPolicy)을 돌고 있는 H5P Interactive Video 에 적용한다.
// 플레이어를 다시 만들지 않고 재생 중에 바꿀 수 있게, 세 군데를 함께 건드린다.
//   1. H5P 인스턴스: preventSkippingMode 와 탐색 막대(jQuery UI 슬라이더)
//   2. iframe 안의 CSS: 숨길 버튼과 배속 항목
//   3. <video> 요소: 화면 조작을 우회한 탐색, 배속 변경을 되돌린다 (seekGuard)
import { type PlayerPolicy, hiddenRates, skippingModeOf } from './policy.ts';
import { createSeekGuard } from './seekGuard.ts';
import type { BlockedAttempt, InteractiveVideoInstance, Progress } from './types.ts';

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
/* 창 채우기(semi fullscreen)일 때 영상 위아래 여백을 흰색 대신 검정으로 */
.h5p-container.h5p-semi-fullscreen { background-color: #000; }
`;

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
    let lastSecond = -1;
    let lastWatchedSecond = -1;
    const report = () => {
      const second = Math.floor(video.currentTime);
      const watchedSecond = Math.floor(guard.maxWatched);
      if (second === lastSecond && watchedSecond === lastWatchedSecond) return;
      lastSecond = second;
      lastWatchedSecond = watchedSecond;
      onProgress?.({
        currentTime: video.currentTime,
        maxWatched: guard.maxWatched,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
      });
    };

    listen(video, 'timeupdate', () => {
      if (!video.seeking) guard.onTimeUpdate(video.currentTime);
      report();
    });
    listen(video, 'ended', () => guard.onEnded());
    listen(video, 'seeking', () => {
      const target = video.currentTime;
      const back = guard.onSeek(target, performance.now());
      if (back === null) return;
      video.currentTime = back;
      // 그 사이에 H5P 가 막힌 위치를 "본 곳"으로 적어 두었을 수 있다.
      if (instance.maxTimeReached > guard.maxWatched) instance.maxTimeReached = guard.maxWatched;
      onBlocked?.({ kind: 'seek', from: back, to: target });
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

  // ── 잠긴 탐색 막대를 누르면 H5P 의 안내 문구("탐색할 수 없습니다")를 띄운다.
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
    policy = next;

    guard.setMode(next.seek);
    instance.preventSkippingMode = skippingModeOf(next.seek);
    instance.controls?.$slider?.slider(next.seek === 'locked' ? 'disable' : 'enable');

    const flags = frameDocument!.body.dataset;
    flags.lmsSeek = next.seek;
    flags.lmsSpeed = next.maxSpeed > 1 ? 'on' : 'off';
    flags.lmsCaptions = next.captions ? 'on' : 'off';
    flags.lmsFullscreen = next.fullscreen ? 'on' : 'off';

    const rates = instance.video.getPlaybackRates?.() ?? [];
    style.textContent =
      POLICY_CSS +
      hiddenRates(rates, next.maxSpeed)
        .map((rate) => `.h5p-chooser li[playback-rate="${rate}"] { display: none !important; }`)
        .join('\n');

    if (video && video.playbackRate > next.maxSpeed) instance.video.setPlaybackRate(next.maxSpeed);
    if (!next.captions) hideCaptions();
    else if (captionsChanged) restoreCaptions();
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
    },
  };
}
