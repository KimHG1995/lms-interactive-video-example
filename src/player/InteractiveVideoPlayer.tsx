// H5P Interactive Video 를 React 에서 쓰는 컴포넌트.
// h5p-standalone 이 iframe 을 만들어 그 안에서 H5P 를 돌리고, 이 컴포넌트는 그 인스턴스에
// 정책(탐색, 배속, 자막, 전체 화면)을 적용하고 xAPI 문장을 밖으로 내보낸다.
import { H5P as H5PStandalone } from 'h5p-standalone';
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';

import { type Challenge, type ChallengeConfig, attachChallenge } from './challengeOverlay.ts';
import { serveContent } from './contentOverride.ts';
import { attachFreeze } from './freeze.ts';
import { type H5PCore, installFullscreenFallback } from './fullscreenFallback.ts';
import { type IdentityConfig, type Lock, attachLock } from './lockOverlay.ts';
import { DEFAULT_POLICY, type PlayerPolicy, watchesAutomation } from './policy.ts';
import { type PolicyController, attachPolicyController } from './policyController.ts';
import { QUESTION_DIALOG_CSS, keepQuestionOpen } from './questionDialog.ts';
import { attachReleaseNotice } from './releaseNotice.ts';
import { type SuspicionWatch, attachSuspicionWatch } from './suspicionWatch.ts';
import type {
  BlockedAttempt,
  ChallengeEvent,
  InteractiveVideoInstance,
  LockEvent,
  Progress,
  Suspicion,
  XapiStatement,
} from './types.ts';

export interface PlayerHandle {
  /** 정책이 허용하면 그 시각으로 옮겨 재생하고 true 를 돌려준다. */
  jumpTo(seconds: number): boolean;
  /** 의심 누적 잠금을 운영자가 풀어 준다 (예: 서버가 잠금 해제를 알려 왔을 때). 잠겨 있었으면 true */
  unlock(): boolean;
}

export interface InteractiveVideoPlayerProps {
  /** h5p.json 과 라이브러리 폴더, content/ 가 들어 있는 (풀어 놓은 .h5p) 폴더의 주소 */
  h5pPath: string;
  /** h5p-standalone 의 frame.bundle.js 와 styles/ 가 있는 폴더의 주소 */
  playerPath: string;
  /**
   * h5pPath 의 content/content.json 대신 쓸 내용 (예: 문제 은행에서 뽑은 문항으로 바꾼 것).
   * 영상 같은 파일 경로는 그대로 h5pPath 의 content/ 기준이다. 바뀌면 플레이어를 다시 만들므로 같은 객체를 유지한다.
   */
  content?: unknown;
  /** 제어 정책. 재생 중에 바꿔도 플레이어를 다시 만들지 않고 적용한다. */
  policy?: PlayerPolicy;
  /** 문항을 풀 때마다 H5P 가 내보내는 xAPI 문장 */
  onXapi?: (statement: XapiStatement) => void;
  onProgress?: (progress: Progress) => void;
  /** 정책 때문에 막거나 되돌린 조작 */
  onBlocked?: (attempt: BlockedAttempt) => void;
  /** 자동 조작으로 의심되는 입력. policy 의 detectAutomation, challengeSuspicious, lockAfter 가운데 하나라도 켜져 있을 때만 불린다. */
  onSuspicion?: (suspicion: Suspicion) => void;
  /**
   * 사람 확인(Cloudflare Turnstile) 설정. policy.challengeSuspicious 가 켜져 있을 때 쓴다.
   * 없으면 의심 입력을 기록만 한다. 값이 같으면 같은 객체를 유지한다.
   */
  challenge?: ChallengeConfig;
  /** 사람 확인을 띄움, 통과, 실패 */
  onChallenge?: (event: ChallengeEvent) => void;
  /**
   * 의심 누적 잠금을 푸는 본인 확인 수단. policy.lockAfter 가 0 보다 클 때 쓴다.
   * 없으면 잠근 뒤 운영자가 풀어 줄 때까지 둔다. 값이 같으면 같은 객체를 유지한다.
   */
  identity?: IdentityConfig;
  /** 의심이 쌓여 잠금, 해제, 본인 확인 실패 */
  onLock?: (event: LockEvent) => void;
  /** H5P 가 플레이어 아래에 붙이는 막대(이용 권한 버튼)를 보일지. 기본값은 보임 */
  frame?: boolean;
  /** iframe 안에 추가로 넣을 CSS. 바깥 화면에 맞춰 색과 글꼴을 바꿀 때 쓴다. */
  frameCss?: string;
  ref?: Ref<PlayerHandle>;
  className?: string;
}

// 문항 안의 문자열은 content.json 에 들어 있고, 플레이어 틀의 문자열만 여기서 바꾼다.
const FRAME_TRANSLATIONS = {
  H5P: {
    fullscreen: '전체 화면',
    disableFullscreen: '전체 화면 끝내기',
    copyrights: '이용 권한',
    copyrightInformation: '이용 권한',
    copyrightsDescription: '이 콘텐츠의 저작권 정보를 봅니다.',
    noCopyrights: '이 콘텐츠에는 저작권 정보가 없습니다.',
    close: '닫기',
    title: '제목',
    author: '저작자',
    year: '연도',
    source: '출처',
    license: '라이선스',
  },
};

type FrameWindow = Window & { H5P?: { instances?: InteractiveVideoInstance[] } };

/** iframe 안에서 Interactive Video 가 조작 막대까지 다 만들 때를 기다린다. */
function waitForInstance(
  iframe: HTMLIFrameElement,
  isCancelled: () => boolean,
): Promise<InteractiveVideoInstance | null> {
  return new Promise((resolve) => {
    const deadline = performance.now() + 30_000;
    const check = () => {
      if (isCancelled()) return resolve(null);
      const instance = (iframe.contentWindow as FrameWindow | null)?.H5P?.instances?.[0];
      if (instance?.controls?.$slider) return resolve(instance);
      if (performance.now() > deadline) return resolve(null);
      window.setTimeout(check, 100);
    };
    check();
  });
}

export function InteractiveVideoPlayer({
  h5pPath,
  playerPath,
  content,
  policy = DEFAULT_POLICY,
  onXapi,
  onProgress,
  onBlocked,
  onSuspicion,
  challenge,
  onChallenge,
  identity,
  onLock,
  frame = true,
  frameCss = '',
  ref,
  className,
}: InteractiveVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<InteractiveVideoInstance | null>(null);
  const controllerRef = useRef<PolicyController | null>(null);
  const watchRef = useRef<SuspicionWatch | null>(null);
  const challengeRef = useRef<Challenge | null>(null);
  const lockRef = useRef<Lock | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // 콜백과 정책이 바뀌었다고 플레이어를 다시 만들지 않도록 최신 값을 ref 로 읽는다.
  const latest = useRef({ policy, onXapi, onProgress, onBlocked, onSuspicion, onChallenge, onLock });
  useEffect(() => {
    latest.current = { policy, onXapi, onProgress, onBlocked, onSuspicion, onChallenge, onLock };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const host = document.createElement('div');
    container.append(host);
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    const start = async () => {
      // 개발 모드(StrictMode)는 이펙트를 한 번 더 돌린다. 한 박자 늦춰 취소된 쪽은 아무것도 만들지 않게 한다.
      await Promise.resolve();
      if (cancelled) return;

      // 넘겨받은 내용이 있으면 h5p-standalone 이 content.json 을 읽는 동안만 그 요청에 대신 돌려준다.
      const stopServing =
        content === undefined ? undefined : serveContent(`${h5pPath}/content/content.json`, content);
      try {
        await new H5PStandalone(host, {
          h5pJsonPath: h5pPath,
          frameJs: `${playerPath}/frame.bundle.js`,
          frameCss: `${playerPath}/styles/h5p.css`,
          frame,
          copyright: frame,
          fullScreen: true,
          // 하위 문항의 문장은 여기에 ?subContentId=... 가 붙은 id 로 나온다.
          xAPIObjectIRI: new URL(`${h5pPath}/`, document.baseURI).href,
          translations: FRAME_TRANSLATIONS,
        });
      } finally {
        stopServing?.();
      }
      if (cancelled) return;

      const core = window.H5P;
      if (core?.fullScreen) cleanups.push(installFullscreenFallback(core as H5PCore));

      const dispatcher = core?.externalDispatcher;
      if (dispatcher) {
        const listener = (event: { data: { statement: XapiStatement } }) =>
          latest.current.onXapi?.(event.data.statement);
        dispatcher.on('xAPI', listener);
        cleanups.push(() => dispatcher.off('xAPI', listener));
      }

      const iframe = host.querySelector('iframe');
      if (!iframe) throw new Error('H5P iframe 이 만들어지지 않았습니다.');
      iframe.setAttribute('allowfullscreen', '');
      const instance = await waitForInstance(iframe, () => cancelled);
      if (cancelled) return;
      if (!instance) throw new Error('H5P Interactive Video 가 준비되지 않았습니다.');

      // Interactive Video 의 틀은 내용이 몇 픽셀 넘치는데, 문항을 닫고 초점이 옮겨 가면 그만큼
      // 위로 밀려 아래에 검은 띠가 생긴다. 넘침을 감추는 틀이므로 밀리지 않게 붙잡아 둔다.
      const frameContainer = iframe.contentDocument?.querySelector('.h5p-container');
      if (frameContainer) {
        const unscroll = () => {
          if (frameContainer.scrollTop !== 0) frameContainer.scrollTop = 0;
        };
        frameContainer.addEventListener('scroll', unscroll);
        cleanups.push(() => frameContainer.removeEventListener('scroll', unscroll));
      }

      // 문항 대화상자: 단추 줄을 아래에 붙여 두고, 화면 크기가 바뀌어도 열어 둔 문항을 유지한다.
      const dialogStyle = iframe.contentDocument?.createElement('style');
      if (dialogStyle) {
        dialogStyle.textContent = QUESTION_DIALOG_CSS;
        iframe.contentDocument?.head.append(dialogStyle);
        cleanups.push(() => dialogStyle.remove());
      }
      cleanups.push(keepQuestionOpen(instance));

      const controller = attachPolicyController({
        iframe,
        instance,
        policy: latest.current.policy,
        onProgress: (progress) => latest.current.onProgress?.(progress),
        onBlocked: (attempt) => latest.current.onBlocked?.(attempt),
      });
      cleanups.push(() => controller.destroy());
      const watch = attachSuspicionWatch({
        iframe,
        instance,
        onSuspicion: (suspicion) => {
          latest.current.onSuspicion?.(suspicion);
          // 의심이 쌓여 잠겼으면 본인 확인을 받는다. 그때는 사람 확인을 띄우지 않는다.
          if (!locker.suspect(suspicion)) challenger.suspect(suspicion);
        },
      });
      cleanups.push(() => watch.destroy());
      // 감시 뒤에 붙인다. 감시가 의심스러운 클릭을 먼저 보고 기록한 다음에 얼린 플레이어가 그 클릭을 삼킨다.
      const freeze = attachFreeze(iframe, instance);
      cleanups.push(() => freeze.destroy());
      // 잠금이 풀리면 포인터가 어디 있는지 모르고, 이어지는 재생은 컴포넌트가 사용자를 대신해 시작한 것이다.
      const released = () => {
        watch.forgetPointer();
        watch.acknowledge();
      };
      // 확인을 띄운 그 입력은 삼켜져 적용되지 않는다. 확인을 마치고 풀리면 그렇다고 알린다.
      const notice = attachReleaseNotice(iframe);
      cleanups.push(() => notice.destroy());
      const challenger = attachChallenge({
        iframe,
        instance,
        freeze,
        onEvent: (event) => {
          if (event.kind === 'opened') notice.hide();
          if (event.kind === 'passed') notice.show();
          latest.current.onChallenge?.(event);
        },
        onRelease: released,
      });
      cleanups.push(() => challenger.destroy());
      const locker = attachLock({
        iframe,
        instance,
        freeze,
        onEvent: (event) => {
          if (event.kind === 'locked') notice.hide();
          // 운영자가 풀었거나 정책에서 끈 것은 수강생이 무엇을 누르던 중이 아니므로 알리지 않는다.
          if (event.kind === 'released' && event.by === 'identity') notice.show();
          latest.current.onLock?.(event);
        },
        onRelease: released,
        takeOver: () => challenger.dismiss(),
      });
      cleanups.push(() => locker.destroy());
      instanceRef.current = instance;
      controllerRef.current = controller;
      watchRef.current = watch;
      challengeRef.current = challenger;
      lockRef.current = locker;
      setStatus('ready');
    };

    start().catch((error: unknown) => {
      if (cancelled) return;
      console.error(error);
      setStatus('error');
    });

    return () => {
      cancelled = true;
      for (const cleanup of cleanups.reverse()) cleanup();
      instanceRef.current = null;
      controllerRef.current = null;
      watchRef.current = null;
      challengeRef.current = null;
      lockRef.current = null;
      host.remove();
    };
  }, [h5pPath, playerPath, content, frame]);

  useEffect(() => {
    if (status !== 'ready') return;
    controllerRef.current?.update(policy);
    challengeRef.current?.update(policy.challengeSuspicious && challenge ? challenge : null);
    lockRef.current?.update(policy.lockAfter, identity ?? null);
    // 감시는 맨 나중에 켠다. 켜는 순간 브라우저 환경(자동화 표시 등)을 알리는데, 그것도 누적 잠금이 세어야 한다.
    watchRef.current?.update(watchesAutomation(policy));
  }, [policy, challenge, identity, status]);

  useEffect(() => {
    const frameDocument = containerRef.current?.querySelector('iframe')?.contentDocument;
    if (status !== 'ready' || !frameDocument || !frameCss) return;
    const style = frameDocument.createElement('style');
    style.textContent = frameCss;
    frameDocument.head.append(style);
    // 글꼴이나 여백이 바뀌면 높이가 달라질 수 있어 H5P 에 다시 재게 한다.
    instanceRef.current?.trigger?.('resize');
    return () => style.remove();
  }, [frameCss, status]);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo(seconds) {
        const instance = instanceRef.current;
        const target = Math.max(0, seconds);
        // 사람 확인이나 의심 누적으로 잠가 둔 동안에는 옮기지 않는다.
        const held = challengeRef.current?.locked || lockRef.current?.locked;
        if (!instance || held || instance.isSkippingProhibited(target)) return false;
        if (instance.dnb?.dialog?.isOpen()) instance.dnb.dialog.close(); // 열려 있던 문항은 닫고 간다
        instance.seek(target);
        // 화면 쪽이 부른 것이므로 이어지는 재생을 입력 없는 재생으로 짚지 않게 한다.
        watchRef.current?.acknowledge();
        instance.play();
        return true;
      },
      unlock() {
        return lockRef.current?.release() ?? false;
      },
    }),
    [],
  );

  return (
    <div className={className} data-status={status}>
      <div ref={containerRef} />
      {status === 'error' && (
        <p role="alert">
          플레이어를 불러오지 못했습니다. <code>pnpm assets</code> 와 <code>pnpm h5p</code> 를 먼저
          실행했는지 확인하세요.
        </p>
      )}
    </div>
  );
}
