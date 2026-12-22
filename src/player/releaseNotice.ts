// 사람 확인이나 본인 확인을 마치고 잠금이 풀린 뒤, 확인을 띄운 그 입력은 적용되지 않았다고 알린다.
//
// 잠근 동안의 입력은 삼킨다 (freeze.ts). 확인을 띄운 바로 그 클릭도 삼켜지므로, 사람이 잘못 걸렸을 때는
// 고른 답이 골라지지 않은 채로 남는다. 모르고 채점을 누르면 빈 답이 채점되니, 풀린 직후에 잠깐 알려 준다.
// 삼킨 클릭을 대신 다시 눌러 주지는 않는다. 의심스러운 입력을 그대로 통과시키는 셈이 되기 때문이다.

const TEXT = '확인을 마쳤습니다. 확인 전에 누른 것은 적용되지 않았으니, 필요하면 다시 눌러 주세요.';

/** 알림을 띄워 두는 시간 (ms) */
const SHOWN_FOR = 7000;

// 알림도 iframe 을 감싼 틀 안에 둔다. 전체 화면에서도 영상 위에 보인다. 누르는 것을 가로막지 않는다.
const NOTICE_CSS = `
.lms-notice-host:not(.h5p-semi-fullscreen):not(:fullscreen) { position: relative; }
.lms-notice {
  position: absolute; top: 8px; left: 50%; z-index: 20; transform: translateX(-50%);
  box-sizing: border-box; width: max-content; max-width: calc(100% - 16px);
  padding: 8px 12px; border-radius: 8px; pointer-events: none;
  background: rgba(17, 24, 39, 0.92); color: #fff; font-size: 13px; line-height: 1.5; text-align: center;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
}
.lms-notice[hidden] { display: none; }
`;

export interface ReleaseNotice {
  /** 알림을 띄운다. 잠시 뒤 스스로 사라진다. */
  show(): void;
  /** 알림을 거둔다 (다시 잠겼을 때). */
  hide(): void;
  destroy(): void;
}

export function attachReleaseNotice(iframe: HTMLIFrameElement): ReleaseNotice {
  const wrapper = iframe.parentElement;
  if (!wrapper) return { show() {}, hide() {}, destroy() {} };
  const hostDocument = iframe.ownerDocument;
  const hostWindow = hostDocument.defaultView ?? window;

  const style = hostDocument.createElement('style');
  style.textContent = NOTICE_CSS;
  hostDocument.head.append(style);
  wrapper.classList.add('lms-notice-host');

  const notice = hostDocument.createElement('p');
  notice.className = 'lms-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  wrapper.append(notice);

  let timer: number | undefined;
  const hide = () => {
    hostWindow.clearTimeout(timer);
    timer = undefined;
    notice.hidden = true;
    // 같은 글을 다시 띄워도 화면 읽기 도구가 읽도록 비워 둔다.
    notice.textContent = '';
  };

  return {
    show() {
      hide();
      notice.textContent = TEXT;
      notice.hidden = false;
      timer = hostWindow.setTimeout(hide, SHOWN_FOR);
    },
    hide,
    destroy() {
      hide();
      notice.remove();
      style.remove();
      wrapper.classList.remove('lms-notice-host');
    },
  };
}
