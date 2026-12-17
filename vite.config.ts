import type { IncomingMessage, ServerResponse } from 'node:http';

import react from '@vitejs/plugin-react';
import { type Plugin, defineConfig, loadEnv } from 'vite';

import { resolvePack } from './scripts/pack.mjs';
import { CHALLENGE_ACTION } from './src/player/challenge.ts';
import {
  type KeySetup,
  clientKeys,
  enforceClaims,
  pickSecret,
  resolveKeys,
  verifyTurnstileToken,
} from './src/server/siteverify.ts';
import { splitList } from './src/server/verifyEndpoint.ts';

// 어느 콘텐츠 묶음으로 띄우고 빌드할지. LMS_PACK 이 없으면 저장소에 든 예제다 (scripts/pack.mjs).
const pack = resolvePack(import.meta.dirname);

/** 개발 서버에서 사람 확인(Turnstile) 토큰을 검증해 주는 주소 */
const VERIFY_PATH = '/api/turnstile/verify';

/**
 * 개발 서버에 토큰 검증 주소를 단다. 실제 서비스에서 LMS 백엔드가 할 일을 로컬에서 흉내 낸다.
 * 실제 키(사이트 키와 비밀 키)가 있으면 그 비밀 키로 검증하고, 토큰의 용도와 발급 주소까지 본다.
 * 없으면 Cloudflare 의 시험용 키를 쓴다. 이때만 요청의 mode 가 reject 면 늘 실패하는 키로 바꿔서
 * 서버가 거절하는 경우를 시험할 수 있다. 키가 한쪽만 있으면 Cloudflare 에 묻지 않고 실패로 답한다.
 * 비밀 키는 답이나 기록에 싣지 않는다.
 * 배포한 화면에서는 같은 일을 Cloudflare Worker 가 한다 (src/server/verifyEndpoint.ts).
 */
function turnstileDevVerify(keys: KeySetup, hostnames: readonly string[]): Plugin {
  const handle = (request: IncomingMessage, response: ServerResponse) => {
    const reply = (status: number, body: unknown) => {
      response.statusCode = status;
      response.setHeader('content-type', 'application/json; charset=utf-8');
      response.end(JSON.stringify(body));
    };
    if (request.method !== 'POST') return reply(405, { success: false, errorCodes: ['method-not-allowed'] });
    let raw = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => {
      // 토큰은 2048자까지다. 그보다 훨씬 큰 요청은 읽지 않는다.
      if (raw.length <= 8192) raw += chunk;
    });
    request.on('end', () => {
      let body: { token?: unknown; mode?: unknown };
      try {
        body = JSON.parse(raw) as typeof body;
      } catch {
        return reply(400, { success: false, errorCodes: ['bad-request'] });
      }
      if (keys.kind === 'incomplete') {
        return reply(200, { success: false, errorCodes: [`keys-missing-${keys.missing}`] });
      }
      const checked =
        keys.kind === 'live'
          ? verifyTurnstileToken(body.token, keys.secret).then((result) =>
              enforceClaims(result, { action: CHALLENGE_ACTION, hostnames }),
            )
          : verifyTurnstileToken(body.token, pickSecret(undefined, body.mode));
      checked.then(
        (result) => reply(200, result),
        () => reply(502, { success: false, errorCodes: ['siteverify-unreachable'] }),
      );
    });
  };
  return {
    name: 'turnstile-dev-verify',
    configureServer(server) {
      server.middlewares.use(VERIFY_PATH, handle);
    },
  };
}

// base 를 상대 경로로 둬서 GitHub Pages 의 하위 경로(/저장소이름/)에서도, 로컬 루트에서도 같은 빌드가 돈다.
export default defineConfig(({ command, mode }) => {
  // 환경 변수와 .env 파일을 함께 읽는다. 실제 Turnstile 키는 .env.development.local 에 두면
  // 개발 서버에서만 읽히고 빌드(배포, 아티팩트)에는 실리지 않는다 (.env.example 참고).
  const env = loadEnv(mode, import.meta.dirname, '');
  // 이 개발 서버가 토큰을 검증하는지. 주소를 따로 정했으면 (배포본의 Worker 등) 검증은 그 서버의 일이다.
  const ownsVerification = command === 'serve' && env.VITE_TURNSTILE_VERIFY_URL === undefined;
  const keys = resolveKeys(env.VITE_TURNSTILE_SITEKEY, env.TURNSTILE_SECRET);
  // 화면 코드에는 키 상태와 사이트 키만 넣는다. 비밀 키는 위의 검증 주소에서만 쓴다.
  const shown = clientKeys(env.VITE_TURNSTILE_SITEKEY, env.TURNSTILE_SECRET, ownsVerification);
  const hostnames = splitList(env.TURNSTILE_HOSTNAMES ?? 'localhost,127.0.0.1');

  return {
    base: './',
    plugins: [react(), turnstileDevVerify(keys, hostnames)],
    publicDir: pack.publicDir,
    // 값이 없으면 기본값으로 돈다. 빈 문자열이면 화면에서 해당 링크를 뺀다 (src/demo/site.ts).
    define: {
      // 다른 묶음에서는 저장소 링크와 내려받기 버튼을 기본으로 뺀다 (공개하지 않는 영상이 든 화면일 수 있다).
      __SOURCE_URL__: JSON.stringify(
        process.env.VITE_SOURCE_URL ??
          (pack.isDefault ? 'https://github.com/KimHG1995/lms-interactive-video-example' : ''),
      ),
      __H5P_DOWNLOAD_URL__: JSON.stringify(
        process.env.VITE_H5P_DOWNLOAD_URL ?? (pack.isDefault ? './berry-smoothie-quiz.h5p' : ''),
      ),
      // 사람 확인에 쓸 사이트 키. 실제 키가 갖춰지지 않았으면 비어 있고, 화면에서 Cloudflare 의 시험용 키를 쓴다.
      __TURNSTILE_SITEKEY__: JSON.stringify(shown.sitekey),
      __TURNSTILE_KEYS__: JSON.stringify(shown.state),
      // 토큰을 검증해 줄 주소. 개발 서버에는 위의 주소가 있다. 빌드한 정적 파일에는 검증할 서버가 없으므로
      // VITE_TURNSTILE_VERIFY_URL 로 따로 둔 서버(배포본에서는 Cloudflare Worker)의 주소를 준다.
      __TURNSTILE_VERIFY_URL__: JSON.stringify(
        env.VITE_TURNSTILE_VERIFY_URL ?? (command === 'serve' ? `.${VERIFY_PATH}` : ''),
      ),
    },
    build: { outDir: pack.siteDir, emptyOutDir: true },
    server: { host: '127.0.0.1', port: 4580 },
    preview: { host: '127.0.0.1', port: 4580 },
  };
});
