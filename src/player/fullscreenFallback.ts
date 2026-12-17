// 전체 화면 요청이 받아들여지지 않는 환경을 위한 보완.
// 앱 안에 든 웹뷰 가운데에는 Fullscreen API 가 있다고 하면서 요청에 답하지 않는 것이 있다.
// 그러면 H5P 는 전체 화면에 들어간 줄 알고 iframe 높이를 풀어 버려 플레이어가 찌그러진 채 멈춘다.
// 요청이 잠깐 안에 실제로 적용되지 않으면 H5P 를 되돌린 뒤, 브라우저 창을 가득 채우는
// H5P 의 "semi fullscreen" 으로 다시 연다. 정상적인 브라우저에서는 아무 일도 하지 않는다.

/** H5P 코어의 전체 화면 함수. (요소, 인스턴스, 끝났을 때 부를 함수, iframe 의 body, 창 채우기 강제) */
type FullScreen = (
  element: unknown,
  instance: unknown,
  exitCallback: unknown,
  body?: ArrayLike<HTMLElement>,
  forceSemi?: boolean,
) => void;

export interface H5PCore {
  fullScreen: FullScreen;
  isFullscreen?: boolean;
  /** 접두사 없는 Fullscreen API 를 쓰면 빈 문자열, 지원하지 않으면 undefined */
  fullScreenBrowserPrefix?: string;
  /** 이 창이 다른 페이지의 iframe 안에 있는지. H5P 는 그렇다고 보면 창 채우기를 하지 않는다 */
  isFramed?: boolean;
}

/** 이 시간 안에 전체 화면이 되지 않으면 받아들여지지 않은 것으로 본다. */
const GRACE_MS = 700;

/** 부모 창의 H5P 코어에 보완을 건다. 돌려주는 함수를 부르면 원래대로 되돌린다. */
export function installFullscreenFallback(core: H5PCore, hostDocument: Document = document) {
  const requestFullScreen = core.fullScreen;
  const wasFramed = core.isFramed;
  // 이 페이지가 통째로 다른 사이트의 iframe 에 들어가 있어도 플레이어에게는 이 창이 바깥 페이지다.
  // 그대로 두면 H5P 가 창 채우기를 조용히 건너뛰어, 전체 화면이 막힌 틀 안에서는 버튼이 먹지 않는다.
  core.isFramed = false;
  let unavailable = false;
  let timer: number | undefined;

  core.fullScreen = (element, instance, exitCallback, body, forceSemi) => {
    if (forceSemi || unavailable || core.fullScreenBrowserPrefix !== '') {
      requestFullScreen.call(core, element, instance, exitCallback, body, forceSemi || unavailable);
      return;
    }
    requestFullScreen.call(core, element, instance, exitCallback, body, false);
    timer = window.setTimeout(() => {
      if (hostDocument.fullscreenElement || !core.isFullscreen) return;
      unavailable = true;
      // H5P 는 fullscreenchange 를 받을 때마다 들어감, 나옴을 번갈아 처리한다.
      // 두 번 보내 "들어갔다가 나온" 것으로 만들면 걸어 둔 클래스와 높이를 스스로 되돌린다.
      hostDocument.dispatchEvent(new Event('fullscreenchange'));
      hostDocument.dispatchEvent(new Event('fullscreenchange'));
      // iframe 쪽 H5P 로 다시 열어야 그쪽의 상태(끝내는 방법)도 함께 맞춰진다.
      const frameCore = (body?.[0]?.ownerDocument.defaultView as { H5P?: H5PCore } | null)?.H5P;
      (frameCore ?? core).fullScreen(element, instance, exitCallback, frameCore ? undefined : body, true);
    }, GRACE_MS);
  };

  return () => {
    window.clearTimeout(timer);
    core.fullScreen = requestFullScreen;
    core.isFramed = wasFramed;
  };
}
