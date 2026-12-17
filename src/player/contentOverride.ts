// h5p-standalone 은 문항 내용을 `${contentJsonPath}/content.json` 주소에서 fetch 로만 읽고, 객체로 넘겨받는 길이 없다.
// 화면에서 만든 내용(예: 문제 은행에서 뽑은 문항)을 쓰려면 그 요청 하나의 응답을 바꿔 준다.
// 서버가 내용을 만들어 주는 서비스라면 이것 대신 contentJsonPath 를 그 주소로 두면 된다.

interface FetchScope {
  fetch: typeof fetch;
}

interface Patch {
  original: typeof fetch;
  wrapper: typeof fetch;
  /** 절대 주소 → 돌려줄 JSON 문자열 */
  overrides: Map<string, string>;
}

const patches = new WeakMap<FetchScope, Patch>();

const urlOf = (input: RequestInfo | URL) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

export interface ServeOptions {
  /** fetch 를 가진 창. 기본값은 window */
  scope?: FetchScope;
  /** 상대 주소를 풀 기준. 기본값은 문서의 주소 */
  base?: string;
}

/**
 * url 로 가는 fetch 요청에 content 를 JSON 으로 돌려주게 한다. 다른 요청은 그대로 지나간다.
 * 돌려받은 함수를 부르면 그만둔다. 플레이어가 내용을 읽은 뒤에는 바로 그만두는 것이 좋다.
 */
export function serveContent(url: string, content: unknown, options: ServeOptions = {}): () => void {
  const scope = options.scope ?? (window as FetchScope);
  const base = options.base ?? document.baseURI;
  const target = new URL(url, base).href;

  let patch = patches.get(scope);
  if (!patch) {
    const original = scope.fetch;
    const overrides = new Map<string, string>();
    const wrapper = ((input: RequestInfo | URL, init?: RequestInit) => {
      const body = overrides.get(new URL(urlOf(input), base).href);
      if (body === undefined) return original.call(scope, input, init);
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }) as typeof fetch;
    patch = { original, wrapper, overrides };
    patches.set(scope, patch);
    scope.fetch = wrapper;
  }
  const active = patch;
  active.overrides.set(target, JSON.stringify(content));

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    active.overrides.delete(target);
    if (active.overrides.size > 0) return;
    patches.delete(scope);
    // 그 사이 다른 코드가 fetch 를 덧씌웠으면 그대로 둔다. 우리 것은 이미 모든 요청을 그대로 넘긴다.
    if (scope.fetch === active.wrapper) scope.fetch = active.original;
  };
}
