// Cloudflare Turnstile 스크립트를 필요할 때 한 번만 불러온다.
// 직접 그리는 방식(render=explicit)으로 불러서, 사람 확인을 띄울 때만 위젯을 만든다.
// https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/

/** turnstile.render 에 넘기는 값 가운데 이 예제가 쓰는 것 */
export interface TurnstileOptions {
  sitekey: string;
  /** 서버 검증 결과에 그대로 실려 오는 꼬리표. 영문, 숫자, _ , - 만 쓴다 (action 32자, cData 255자까지) */
  action?: string;
  cData?: string;
  language?: string;
  theme?: 'light' | 'dark' | 'auto';
  size?: 'normal' | 'flexible' | 'compact';
  /** 실패했을 때 위젯이 스스로 다시 시도할지 */
  retry?: 'auto' | 'never';
  callback?: (token: string) => void;
  /** true 를 돌려주면 위젯이 오류를 콘솔에 따로 적지 않는다 */
  'error-callback'?: (code?: string | number) => boolean | void;
  'timeout-callback'?: () => void;
  'unsupported-callback'?: () => void;
}

export interface TurnstileApi {
  /** 위젯을 그리고 그 id 를 돌려준다 */
  render(container: HTMLElement | string, options: TurnstileOptions): string | null | undefined;
  /** 위젯과 딸린 요소를 지운다. 콜백은 불리지 않는다. */
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** 이 시간 안에 스크립트가 오지 않으면 불러오지 못한 것으로 본다 (막혀서 답이 없는 경우). */
const LOAD_TIMEOUT_MS = 15_000;

let pending: Promise<TurnstileApi> | undefined;

/** 스크립트를 불러와 turnstile 객체를 돌려준다. 실패하면 다음에 부를 때 처음부터 다시 시도한다. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  pending ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    const giveUp = () => {
      window.clearTimeout(timer);
      pending = undefined;
      script.remove();
      reject(new Error('Turnstile 스크립트를 불러오지 못했습니다.'));
    };
    const timer = window.setTimeout(giveUp, LOAD_TIMEOUT_MS);
    script.addEventListener('load', () => {
      if (!window.turnstile) return giveUp();
      window.clearTimeout(timer);
      resolve(window.turnstile);
    });
    script.addEventListener('error', giveUp);
    document.head.append(script);
  });
  return pending;
}
