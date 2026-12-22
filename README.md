# LMS 인터랙티브 비디오 예제

LMS 에 넣을 인터랙티브 비디오 퀴즈의 레퍼런스 예제입니다.
과일(베리 스무디) 영상 위에 한국어 퀴즈를 얹은 H5P Interactive Video 콘텐츠와,
그것을 React 에서 띄우고 탐색, 배속, 문항 풀이, 자막, 전체 화면을 플래그로 제어하는 플레이어 컴포넌트가 들어 있습니다.
AI 에이전트나 매크로가 대신 수강하는 것을 잡아 멈춰 세우는 플래그(의심 기록, 사람 확인, 누적 잠금과 패스키 본인 확인)도 있습니다.
H5P 서버 없이 정적 호스팅만으로 돌고, LMS 업로드용 `.h5p` 파일도 함께 만듭니다.

**데모: <https://kimhg1995.github.io/lms-interactive-video-example/>**

## 빠른 시작

```bash
pnpm install
```

```bash
pnpm assets
```

```bash
pnpm dev
```

`pnpm dev` 가 H5P 패키지를 만든 뒤 <http://127.0.0.1:4580/> 에서 미리보기를 띄웁니다.
Node 22.18 이상, `zip` 과 `unzip` 명령이 필요합니다 (macOS, Linux 기본 포함).

| 명령 | 하는 일 |
| --- | --- |
| `pnpm assets` | H5P 라이브러리 묶음과 영상을 `vendor/` 에, 화면 글꼴을 `public/fonts/` 에 내려받음. 이미 있으면 건너뜀 (`--force` 로 다시 받음) |
| `pnpm h5p` | `h5p-content/` 로 H5P 패키지를 만들어 `public/` 에 둠 |
| `pnpm dev` | `h5p` 후 Vite 개발 서버 |
| `pnpm build` | `h5p`, 타입 검사 후 `dist/site/` 에 정적 사이트 생성 |
| `pnpm preview` | `dist/site/` 를 띄워 확인 |
| `pnpm test` | 제어 로직 단위 테스트 (`node --test`) |
| `pnpm artifact` | 재생에 필요한 파일만 추린 묶음을 `dist/artifact/` 에 만듦 (아래 "다른 곳에 올리기") |

GitHub Pages 배포는 명령이 아니라 `main` 에 올리면 `.github/workflows/pages.yml` 이 합니다 (아래 "실제 키로 돌리기").

## 산출물

| 경로 | 내용 |
| --- | --- |
| `public/berry-smoothie-quiz.h5p` | LMS (Moodle, WordPress, Lumi 등) 업로드용 패키지. 영상 포함, 약 17 MB |
| `public/h5p/` | 같은 패키지를 풀어 놓은 폴더. 플레이어가 이 폴더를 직접 읽음 |
| `public/h5p/content/content.json` | 최종 콘텐츠 정의. 다른 콘텐츠를 만들 때 참고할 실제 형태 |
| `public/player/` | h5p-standalone 이 iframe 안에 싣는 H5P 코어 |
| `public/lesson.json` | 미리보기 화면에 적을 글(차시, 영상 출처)과 문제 은행 |
| `dist/site/` | 위의 것들과 React 앱을 묶은 정적 사이트 |

`dist/site/` 는 통째로 정적 사이트라 아무 정적 호스팅에나 올릴 수 있습니다.
영상 탐색이 되려면 서버가 HTTP Range 요청을 지원해야 합니다.

## 다른 곳에 올리기

`dist/site/` 는 파일이 1,800개가 넘고 50 MB 쯤 됩니다. 편집기용 라이브러리와 번역 파일, `.h5p` 압축본까지 들어 있기 때문입니다.
파일 수나 형식에 제한이 있는 곳(Claude 아티팩트 등)에는 `pnpm artifact` 로 만든 `dist/artifact/` 를 올립니다.
재생에 실제로 쓰이는 150여 개, 16 MB 쯤만 남기고, 화면에서 소스 저장소 링크와 `.h5p` 내려받기 버튼을 뺍니다.

두 링크는 빌드할 때 환경 변수로 바꿀 수 있습니다. 빈 문자열을 주면 화면에서 빠집니다.

| 환경 변수 | 기본값 | 쓰이는 곳 |
| --- | --- | --- |
| `VITE_SOURCE_URL` | 이 저장소 주소 | 화면 아래의 "소스" 링크 |
| `VITE_H5P_DOWNLOAD_URL` | `./berry-smoothie-quiz.h5p` | `.h5p 내려받기` 버튼 |

다른 사이트의 iframe 안에 넣어도 동작합니다. 다만 그 iframe 에 `sandbox` 를 건다면 `allow-scripts` 와
`allow-same-origin` 이 둘 다 있어야 합니다. 플레이어가 안쪽에 만드는 iframe 을 직접 다루기 때문입니다.
바깥에서 전체 화면을 허용하지 않으면 창 채우기로 바뀝니다. 주소 플래그는 iframe 의 `src` 에 붙여야 합니다.

## 문항 구성

| 시점 | 유형 | H5P 라이브러리 | 배점 | 보여 주는 기능 |
| --- | --- | --- | --- | --- |
| 0:01 | 재료 목록 팝업 | `H5P.Text` | 없음 | 채점 없는 정보 버튼, 영상 계속 재생 |
| 0:12 | 객관식 | `H5P.MultiChoice` | 1 | 오답이면 0:09 로 되돌아가는 분기 (adaptivity) |
| 0:29 | 참/거짓 | `H5P.TrueFalse` | 1 | 버튼 없이 영상 위에 바로 펼치는 poster 방식 |
| 0:35 | 빈칸 채우기 | `H5P.Blanks` | 3 | 한글 입력, 빗금으로 복수 정답 |
| 0:45 | 단어 끌어다 놓기 | `H5P.DragText` | 5 | 드래그 앤 드롭 |
| 0:57 | 단일 선택 묶음 | `H5P.SingleChoiceSet` | 2 | 문항 안에 낱개 질문 2개, 자동 넘김 |
| 1:02 | 마무리 요약 | `H5P.Summary` | 2 | 알맞은 문장 고르기, 오답 횟수만큼 감점 |
| 1:06 | 제출 화면 | 내장 | | 문항별 점수표, 답안 제출 (xAPI `completed`) |

그 밖에 구간 책갈피 6개, 한국어 자막 트랙 (WebVTT), 영상 출처 표기, 화면 문자열 한국어화가 들어 있습니다.
만점은 14점입니다.

## 문제 은행과 무작위 출제

구간마다 문제를 여럿 준비해 두면, 화면을 열 때마다(새로 고칠 때마다) 구간에서 하나씩 뽑아 냅니다.
같은 내용을 객관식, 참/거짓, 빈칸 채우기, 끌어다 놓기처럼 유형을 바꿔 만들어 두면 문제도 푸는 방식도 매번 달라집니다.
저장소에 든 과일 예제에는 문제 은행이 없어 늘 같은 문항이 나옵니다. 묶음의 `content.mjs` 에 `createPool` 을 두면 켜집니다.

```js
// content.mjs
export async function createPool(h) {
  const place = { duration: { from: 28, to: 31 }, x: 5, y: 40, displayType: 'button', pause: true, label: '<p>문제 1</p>' };
  return {
    slots: [
      {
        id: 'definition', // 구간 이름
        variants: [
          // 이 가운데 하나가 나온다. 하나하나는 interactions 에 넣는 것과 같은 모양이다.
          { ...place, action: await h.sub('H5P.MultiChoice', 'a-choice', '뜻 고르기', { /* ... */ }) },
          { ...place, action: await h.sub('H5P.TrueFalse', 'a-true-false', '맞는 설명인가', { /* ... */ }) },
          { ...place, action: await h.sub('H5P.Blanks', 'a-blanks', '낱말 쓰기', { /* ... */ }) },
        ],
      },
      // 구간을 더 둔다
    ],
  };
}
```

- **뽑는 규칙** (`src/quiz/draw.ts`): 구간마다 하나. 한 번에 같은 유형(H5P 라이브러리)이 되도록 겹치지 않게,
  고를 유형이 적은 구간부터 정합니다. 유형이 모자라면 가장 덜 나온 유형부터 씁니다.
- **출제 번호**: 뽑기는 번호(seed)로 정해집니다. 주소에 `?seed=482913` 을 붙이면 같은 구성으로 열리고,
  없으면 열 때마다 새 번호를 씁니다. 미리보기의 "문항 구성" 에 이번 번호와 "다시 뽑기" 단추가 있습니다.
- **빌드**: `scripts/build-h5p.mjs` 가 문제 은행을 `public/lesson.json` 에 담습니다. 패키지(`content.json`, `.h5p`)에는
  구간마다 첫 번째 문제를 넣습니다. 무작위 출제를 모르는 LMS 에 올리면 이 구성으로 나옵니다.
- **플레이어**: 화면이 뽑은 문항으로 `content.json` 의 해당 문항을 바꿔 끼워(`applyDraw`) 컴포넌트의 `content` 로
  넘깁니다. 문제 은행에 없는 인터랙션(안내 팝업 등)은 그대로 둡니다.

알아 둘 점입니다.

- 뽑힌 유형에 따라 만점이 달라집니다 (끌어다 놓기는 빈칸 수, 단일 선택 묶음은 질문 수만큼).
  성적에 쓸 때는 점수 대신 비율(`result.score.scaled`)로 맞추거나 구간마다 배점이 같은 문제끼리 묶으세요.
- 문제 은행 전체가 정답과 함께 브라우저로 내려옵니다 (H5P 콘텐츠가 원래 그렇습니다).
  실제 서비스에서는 서버가 뽑아서 그 응시에 낸 문제를 기록하고, 뽑힌 문항만 든 `content.json` 을 내려 주는 편이 맞습니다.
  `drawQuiz`, `applyDraw` 는 화면이 없는 순수 함수라 서버에서 그대로 쓸 수 있고, 그때는 h5p-standalone 의
  `contentJsonPath` 를 그 주소로 두면 됩니다. 이어 보기(상태 저장)를 붙인다면 같은 번호로 다시 뽑아야 합니다.
- h5p-standalone 은 문항 내용을 `content.json` 주소에서 `fetch` 로만 읽습니다. 그래서 `content` 를 넘기면
  컴포넌트가 플레이어를 만드는 동안만 그 요청 하나의 응답을 바꿔 줍니다 (`src/player/contentOverride.ts`).

## 플레이어 제어

건너뛰기나 지나친 배속, 문제 건너뛰기 같은 부정 수강을 막을 때 켜는 플래그입니다.
미리보기 오른쪽 패널의 라디오 버튼과 체크박스로 바꾸거나, 컴포넌트의 `policy` 로 넘기거나, 주소에 붙입니다.
바꾸면 플레이어를 다시 만들지 않고 재생 중에 바로 적용됩니다.

| `policy` | 주소 | 값 | 동작 |
| --- | --- | --- | --- |
| `seek` | `seek` | `free` (기본) | 어디로든 이동 |
| | | `watched` | 이미 본 곳까지만 이동. 앞으로 건너뛸 수 없음 |
| | | `locked` | 탐색 막대, 10초 되감기, 책갈피를 모두 막음. 진행 막대는 보이기만 함 |
| `maxSpeed` | `speed` | `2` (기본), `1.5`, `1` | 고를 수 있는 최고 배속. `1` 이면 배속 버튼을 숨김 |
| `captions` | `captions` | `1` (기본), `0` | 자막 버튼. 끄면 자막도 꺼짐 |
| `fullscreen` | `fullscreen` | `1` (기본), `0` | 전체 화면 버튼 |
| `pauseWhenHidden` | `pauseHidden` | `0` (기본), `1` | 다른 탭으로 가면 영상을 멈춤 |
| `requireAnswer` | `answer` | `0` (기본), `1` | 문제가 나오면 풀기 전에는 재생할 수 없음. 풀지 않고 건너뛰면 그 문제로 되돌림 |
| `retry` | `retry` | `1` (기본), `0` | 채점 뒤의 "다시 시도" 버튼. 끄면 한 번만 풀 수 있음 |
| `solutions` | `solutions` | `1` (기본), `0` | 채점 뒤의 "해답 보기" 버튼 |
| `contextMenu` | `menu` | `1` (기본), `0` | 플레이어 위의 마우스 오른쪽 버튼 메뉴. 끄면 조작 막대와 문항 창에서도 막음 |
| `detectAutomation` | `auto` | `0` (기본), `1` | 자동 조작으로 의심되는 입력을 기록. 막지는 않고 `onSuspicion` 으로 알림 |
| `challengeSuspicious` | `captcha` | `0` (기본), `1` | 이벤트만 찍히는 클릭이나 기계적인 경로의 클릭이 잡히면 영상을 멈추고 사람인지 확인 (Cloudflare Turnstile). 의심 입력도 함께 기록 |
| `lockAfter` | `lock` | `0` (기본), `1`, `3`, `5` | 의심이 그 횟수만큼 쌓이면 수강을 잠그고 본인 확인을 요구. 의심 입력도 함께 기록 |

기본값은 아무것도 막지 않습니다. PIP(화면 속 화면)와 영상 화면 위의 오른쪽 버튼 메뉴는 플래그가 아닙니다.
H5P 의 영상 플레이어가 늘 막습니다.
컴포넌트가 막는 오른쪽 버튼 메뉴는 플레이어 안쪽까지입니다. 미리보기 화면은 같은 플래그로 바깥 화면도
막습니다 (`src/App.tsx`). 자체 서비스에서는 수강 화면 쪽에서 막으세요.
미리보기 패널의 체크박스는 탐색, 배속, 문항, 기기 조작 모두 "체크하면 제한" 으로 맞췄습니다.
`retry`, `solutions`, `contextMenu` 는 값이 허용 여부라서 패널에서는 뒤집어 보여 줍니다 (예: "다시 풀기 금지").

예를 들어 탐색을 잠그고 배속을 1.5배까지만 여는 주소는
<https://kimhg1995.github.io/lms-interactive-video-example/?seek=locked&speed=1.5> 입니다.
수강 화면에 가깝게 조이려면 `?seek=watched&speed=1&answer=1&retry=0&solutions=0&menu=0&pauseHidden=1` 처럼 붙입니다.

미리보기 화면의 "교육수강 필독사항" 과 "기기 조작시 주의!" 는 지금 켜진 플래그에서 만들어집니다
(`src/demo/lessonNotes.ts`). 플래그를 바꾸면 문구도 따라 바뀝니다.

### 어떻게 막는가

세 군데를 함께 건드립니다 (`src/player/policyController.ts`).

- **H5P 자체 기능**: Interactive Video 의 `preventSkippingMode` (`none`, `forward`, `both`) 를 인스턴스에 바로 넣습니다.
  탐색 막대, 타임라인 위의 문항 점, 책갈피, 제출 화면의 문항 링크가 모두 이 값을 따릅니다.
  오답이면 앞 장면으로 보내는 분기는 H5P 가 강제 이동으로 처리해서 잠금이어도 동작합니다.
- **CSS**: iframe 안에 스타일을 넣어 버튼과 배속 항목, 채점 뒤의 "다시 시도", "해답 보기" 버튼을 감춥니다.
- **`<video>` 요소 감시**: 화면을 거치지 않은 조작, 예를 들어 개발자 도구에서 `video.currentTime` 이나
  `playbackRate` 를 바꾸는 것을 `seeking`, `ratechange` 이벤트에서 되돌리고 `onBlocked` 로 알립니다.
  "가장 멀리 도달한 시각"은 `src/player/seekGuard.ts` 가 따로 셉니다.
- **막은 조작 기록**: 화면 조작을 막은 것도 `onBlocked` 로 알립니다. 탐색 막대, 책갈피, 타임라인의 문항 점으로
  막힌 위치에 가려 하면 H5P 가 안내 문구를 띄우는데, 그 자리에서 함께 기록합니다 (`direct: false`).
  화면을 거치지 않고 재생 위치를 바꿨다가 되돌려진 것은 `direct: true` 로 구분됩니다.
- **문항 풀이 확인**: 문항마다 xAPI `answered`, `completed` 를 들어 채점된 문항을 적어 둡니다.
  풀지 않은 문항이 나온 뒤에는 재생이 시작되는 즉시 다시 멈추고, 그 문항을 지나친 위치에 있으면
  문항이 나오는 시각으로 되돌립니다 (`src/player/answerGate.ts`). 오답이어도 채점했으면 푼 것으로 칩니다.
  텍스트 팝업처럼 채점이 없는 인터랙션은 세지 않습니다.

### 진도와 실제 시청 시간

`onProgress` 는 "어디까지 갔는가"와 "실제로 얼마나 봤는가"를 따로 알려 줍니다 (`src/player/watchLog.ts`).
자유 탐색에서는 끝으로 건너뛰기만 해도 `maxReached` 가 영상 끝이 되므로, 이수 판정에 `maxReached` 를 쓰면 안 됩니다.

| 값 | 뜻 | 쓰임 |
| --- | --- | --- |
| `currentTime` | 지금 재생 위치 (초) | 이어 보기 |
| `maxReached` | 가장 멀리 도달한 위치 (초). 건너뛴 위치도 들어감 | "본 곳까지만" 탐색의 한계선 |
| `watchedSeconds` | 실제로 재생한 시간 (초). 같은 곳을 다시 봐도 한 번만 셈 | 시청 시간 |
| `watchedRanges` | 실제로 재생한 구간 `[시작, 끝]` 목록. 건너뛴 사이는 빠짐 | 안 본 구간 찾기 |
| `completionRate` | `watchedSeconds / duration` (0 ~ 1) | 이수 판정용 시청률 |

구간은 브라우저가 적어 두는 `video.played` 를 모은 것입니다. 배속으로 봐도 재생한 구간은 그대로 셉니다.

### 자동 조작 의심 기록

`detectAutomation` 을 켜면 수강 화면의 입력과 브라우저 환경을 지켜보다가, 사람이 직접 한 것이 아닐 수 있는 것을
`onSuspicion` 으로 알립니다 (`src/player/suspicion.ts`, `typing.ts`, `suspicionWatch.ts`). 막지는 않습니다.
AI 에이전트나 매크로가 수강생 대신 화면을 조작하는 경우를 겨냥합니다.

| `kind` | 무엇을 보는가 | 걸리는 예 | 누적 잠금에 셈 |
| --- | --- | --- | --- |
| `webdriver` | 브라우저가 자동화 도구로 조종되고 있다고 스스로 밝힘 (`navigator.webdriver`). 켤 때 한 번 | Selenium, Playwright, Puppeteer 기본 설정 | 예 |
| `headless` | 화면 없이 도는 브라우저라고 스스로 밝힘 (User-Agent 의 `HeadlessChrome`). 켤 때 한 번 | 서버에서 도는 헤드리스 Chrome | 예 |
| `software-gpu` | 그래픽을 소프트웨어로 그림 (WebGL 장치 이름이 SwiftShader, llvmpipe 등). 켤 때 한 번. `note` 는 장치 이름 | 그래픽 장치가 없는 서버나 가상 머신의 브라우저 | 아니오 |
| `scripted` | 스크립트가 만든 클릭 (`isTrusted` 가 `false`) | 콘솔이나 확장 프로그램의 `element.click()` | 예 |
| `pathless` | 마우스가 오는 경로 없이 한 번에 건너뛰어 와서 누른 클릭. 건너뛴 뒤 세 걸음이 이어지기 전에 누른 것도 든다 | 좌표로 누르는 원격 조종 도구, 화면을 보고 누르는 AI 에이전트, 올려놓기 뒤에 누르는 자동화 도구 | 예 |
| `robotic` | 똑같은 걸음의 곧은 경로로 와서 누른 클릭 (잇따른 점 12개가 5px 이상의 같은 간격으로 한 줄) | 경로를 일정한 간격으로 나눠 그리는 자동화 도구 | 예 |
| `no-input-play` | 사용자 입력이 5초 넘게 없었는데 재생이 시작됨 | 스크립트의 `video.play()` | 예 |
| `no-input-answer` | 문제가 보인 뒤로 사용자 입력이 한 번도 없었는데 채점됨 (`value` 는 걸린 ms) | 스크립트가 답을 넣고 채점 | 예 |
| `fast-answer` | 문제가 보이고 1.5초 안에 채점 (`value` 는 걸린 ms) | 문제를 읽지 않고 답을 넣는 스크립트 | 아니오 |
| `regular-answers` | 세 문제 이상을 0.25초 차이 안의 같은 시간에 풂 (`value` 는 시간 차이 ms) | 정해진 간격으로 도는 매크로 | 아니오 |
| `silent-text` | 빈칸의 글이 입력 이벤트 없이 바뀜 (`value` 는 글자 수) | 스크립트가 빈칸의 `value` 를 직접 넣음 | 예 |
| `scripted-text` | 스크립트가 만든 `input` 이벤트로 빈칸이 채워짐 (`isTrusted` 가 `false`) | 값을 넣고 `dispatchEvent` 로 이벤트를 보내는 스크립트 | 예 |
| `inserted-text` | 키를 누르지 않았는데 글자 둘 이상이 한 번에 들어옴 (`value` 는 글자 수) | Playwright 의 `fill`, CDP 의 `Input.insertText` | 예 |
| `uncomposed-hangul` | 한글이 자판의 조합 과정 없이 들어옴. 빈칸마다 한 번 | 한글을 한 글자씩 넣는 자동 타이핑 | 예 |
| `fast-keys` | 뗀 뒤에 누르기를 30ms 안쪽 간격으로 네 번 이음 (`value` 는 그 가운데 가장 긴 간격 ms) | 지연 없는 자동 타이핑, Tab 과 Enter 를 몰아 보내는 조작 | 예 |
| `regular-keys` | 키 여섯 번의 간격이 10ms 차이 안으로 같음 (`value` 는 차이 ms) | 일정한 지연을 준 자동 타이핑 | 아니오 |
| `pasted-text` | 빈칸에 붙여 넣거나 끌어다 놓음 (`value` 는 글자 수) | 클립보드로 답을 넣는 조작. 사람도 흔히 함 | 아니오 |

기록에는 그때의 재생 위치(`at`)와 누른 대상의 이름(`target`)이 함께 옵니다. 빈칸에서 짚은 기록에는 글자 수만 싣고 답은 싣지 않습니다.

- 포인터는 플레이어 안뿐 아니라 바깥 수강 화면에서도 따라갑니다. 수강 화면의 다른 곳을 누르다가 움직임 없이
  플레이어를 누르는 것도 `pathless` 로 잡습니다. 화면을 연 뒤의 첫 클릭처럼 포인터가 어디 있었는지 모를 때는 판단하지 않습니다.
  움직임이 없었다는 것만으로 의심하면, 마우스를 올려 둔 채 화면을 열었거나 키보드로 창을 바꿔 돌아와 그대로 누른 사람이 걸립니다.
- 한 번에 60px 넘게 건너뛴 뒤에는 걸음이 세 번 이어져야 다가온 경로로 봅니다. 제자리의 이동 이벤트는 걸음으로 치지 않습니다.
  사람 손은 크게 움직인 뒤 멈추기까지 여러 걸음에 걸쳐 느려지지만, 자동화 도구는 건너뛴 자리에서 이동 이벤트만 한두 번 더 냅니다
  (올려놓기를 한 다음 누르기).
- 키보드로 단추를 누르면 H5P 가 그 키 입력을 받아 스스로 `click()` 을 냅니다. 방금 한 입력에 딸려 나온
  스크립트 클릭은 그래서 넘깁니다. 손가락과 펜, 키보드로 누른 것은 경로를 따지지 않습니다.
- 키보드의 재생, 일시 정지 키(미디어 키)는 감시하는 동안 컴포넌트가 직접 받아서 입력으로 칩니다 (Media Session).
  받지 않으면 페이지에는 입력 없이 재생이 시작된 것처럼 보입니다.
- 바깥 화면의 단추로 `jumpTo` 를 부르는 것처럼 수강 화면이 스스로 재생시키는 경우는 그 단추를 누른 것이 입력으로 남아 걸리지 않습니다.

글을 적는 문항(빈칸 채우기)은 두 방향에서 봅니다 (`src/player/typing.ts`).

- **제출 때 대조.** 스크립트가 빈칸의 `value` 를 직접 넣으면 이벤트가 하나도 나지 않습니다. 그래서 마지막으로 입력 이벤트를
  본 때의 글을 적어 두었다가, 누름이나 키가 문항에 닿기 전과 채점될 때 지금의 글과 맞춰 봅니다. 다르면 `silent-text` 입니다.
  한 글자만 치고 나머지를 넣어도 잡습니다. 빈칸 채우기가 채점하며 스스로 떼는 앞뒤 공백과 다시 풀기로 비우는 것은 넘깁니다.
- **입력 순간의 모양.** 이벤트는 났지만 사람의 타자와 다른 것을 봅니다. 사람이 한글을 치면 자판이 조합 이벤트
  (`compositionstart`, `insertCompositionText`)를 내고, 영문은 키 하나에 글자 하나가 옵니다. 자동화 도구는 완성된 글을 바로 넣습니다.
- 키 간격은 이벤트를 처리한 시각이 아니라 이벤트가 생긴 시각(`event.timeStamp`)으로 잽니다. 사람이 빨리 칠 때는 앞의 키를
  떼기 전에 다음 키를 누르므로, 떼고 누르기를 30ms 안쪽으로 잇는 것만 빠른 키로 봅니다. 누르고 있어서 되풀이되는 키와
  Shift 같은 보조 키는 세지 않습니다. 플레이어 안의 모든 키를 보므로 Tab 과 Enter 만으로 조작하는 경우에도 적용됩니다.
- 입력의 모양과 키 간격은 손으로 누르는 자판을 쓰는 기기에서만 봅니다 (터치 화면이 없고 주된 포인터가 마우스인 기기).
  휴대폰 자판은 낱말을 통째로 넣고 한글을 조합 이벤트 없이 넣기도 합니다. 터치 화면이 달린 노트북도 보지 않는 쪽에 듭니다.
  `silent-text`, `scripted-text`, `pasted-text` 는 기기와 상관없이 봅니다.

어림짐작이라는 점을 감안해야 합니다.

- 사람이 걸릴 수 있습니다. 음성 제어나 스위치 제어 같은 보조 기기, 터치패드의 탭, 원격 데스크톱은 경로 없이 누릅니다.
  키보드로 포인터를 옮기는 기능(macOS 의 마우스 키 등)은 똑같은 걸음으로 움직입니다. 가상 PC 는 그래픽을 소프트웨어로 그립니다
  (그래서 `software-gpu` 는 잠금에 세지 않습니다).
  그래서 판정이 아니라 **참고 자료**입니다. 한 건으로 불이익을 주지 말고, 서버에서 시청 시간, 응답 시간과 함께 보세요.
- 사람처럼 속도를 바꾸고 흔들리는 경로를 만들어 움직이며 뜸을 들이는 자동 조작은 걸리지 않습니다. 브라우저 안의 검사는
  모두 그렇듯 스크립트를 고치면 끌 수도 있습니다.
- 빈칸에서는 음성 입력, 문구를 대신 넣어 주는 도구, 글을 고쳐 주는 확장 프로그램이 `inserted-text` 나 `scripted-text` 로
  걸릴 수 있습니다. 원격 데스크톱이나 가상 PC 에서는 통신이 밀렸다가 키 입력이 한꺼번에 들어와 `fast-keys` 로 걸릴 수 있습니다.
  반대로 한글 자판의 조합 과정까지 흉내 내고 간격을 흩뜨리는 자동 입력은 걸리지 않습니다.
  붙여넣기는 사람도 흔히 하므로 세지 않습니다. 그래서 클립보드로 답을 넣는 에이전트는 기록만 남습니다.
- 입력을 지켜보는 기능이므로 수강생에게 알려야 합니다. 미리보기 화면은 켜면 "교육수강 필독사항" 과 "기기 조작시 주의!" 에 문구를 넣습니다.

### 의심스러운 클릭에 사람 확인

`challengeSuspicious` 를 켜면, 위 표의 `scripted`, `pathless`, `robotic` 처럼 사람 손으로 보이지 않는
클릭이 잡혔을 때 영상을 멈추고 [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) 로 사람인지 확인합니다
(`src/player/challenge.ts`, `challengeOverlay.ts`, `turnstile.ts`). 나머지 의심은 기록만 합니다.

확인하는 동안에는 이렇게 됩니다.

- 확인을 띄운 바로 그 클릭은 먹지 않습니다. 재생 중이었으면 멈추고, 통과하면 이어서 재생합니다.
  통과한 뒤에는 그 클릭이 적용되지 않았으니 다시 누르라고 플레이어 위에 잠깐 알립니다 (`releaseNotice.ts`).
  사람이 잘못 걸렸을 때 고른 답이 골라지지 않은 줄 모르고 채점하는 일을 줄이려는 것입니다. 삼킨 클릭을 대신 눌러 주지는 않습니다.
  패스키로 잠금을 풀었을 때도 같은 안내를 띄웁니다.
- 플레이어를 덮는 창을 띄우고 iframe 을 `inert` 로 만듭니다. 전체 화면 중에도 그 안에 뜹니다.
- 플레이어 안으로 직접 보내는 클릭과 키 입력은 삼키고, 누가 영상을 재생시키면 다시 멈춥니다 (`freeze.ts`). `jumpTo` 도 먹지 않습니다.
  잠긴 동안의 스크립트 클릭도 의심 기록에는 남습니다.
- 위젯이 실패하거나 서버가 토큰을 거절하면 잠근 채로 두고 "다시 시도" 단추를 보입니다.
  확인 도구를 불러오지 못했을 때도 잠근 채로 둡니다 (도구를 막아서 지나가는 것을 피하려는 선택입니다).
- 띄움, 통과, 실패는 `onChallenge` 로 알립니다. 통과에는 걸린 시간과 서버 검증 여부가 실립니다.

컴포넌트에는 사이트 키와 토큰 검증 함수를 넘깁니다.

```tsx
<InteractiveVideoPlayer
  policy={{ ...DEFAULT_POLICY, challengeSuspicious: true }}
  challenge={{
    sitekey: '사이트 키',
    // 위젯이 낸 토큰을 백엔드로 보내 Cloudflare 의 siteverify 로 검증한다. 닿지 못했으면 오류를 던진다.
    verify: async (token, cause) => {
      const response = await fetch('/api/turnstile/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, cause }),
      });
      if (!response.ok) throw new Error('검증 서버에 닿지 못함');
      return (await response.json()) as { success: boolean; code?: string };
    },
  }}
  onChallenge={(event) => {
    // { kind: 'opened' | 'passed' | 'failed', cause, at, ... } 감사 기록용
  }}
/>
```

`verify` 를 빼면 위젯의 통과만 믿습니다. 그러면 화면 쪽 스크립트가 통과 콜백을 직접 불러 뚫을 수 있으므로
실제 서비스에서는 꼭 넣으세요. 백엔드가 할 일은 `src/server/siteverify.ts` 에 있습니다 (토큰과 비밀 키를
`https://challenges.cloudflare.com/turnstile/v0/siteverify` 에 보내 `success` 를 확인). 토큰은 5분 동안 한 번만 쓸 수 있습니다.

#### 로컬에서 시험하기

키 없이 바로 돕니다. `pnpm dev` 로 띄우고 <http://127.0.0.1:4580/?captcha=1> 을 엽니다.

1. 오른쪽 패널에서 "의심스러운 클릭에 사람 확인" 을 켭니다 (위 주소는 이미 켜져 있습니다).
2. "스크립트 클릭 보내기" 를 누릅니다. 플레이어의 재생 단추를 `element.click()` 으로 눌러 확인 창을 띄웁니다.
   개발자 도구 콘솔에서 직접 눌러도 되고, 원격 조종 도구나 AI 에이전트에게 플레이어를 조작하게 해도 됩니다.
3. 결과는 패널 아래의 "사람 확인", "의심 기록" 에 적히고, 어떤 키로 도는지는 "Turnstile 키" 에 적힙니다.

키가 없으면 Cloudflare 가 공개한 시험용 키로 돕니다. 시험용 키는 실제 판정을 하지 않고 늘 통과합니다
(토큰도 고정된 가짜 값이고, 시험용 비밀 키만 그 토큰을 받습니다). 실패하는 경우는 주소에 값을 붙여서 봅니다.
시험용 키일 때만 먹고, 화면에는 고르는 곳이 없습니다.

| 주소 | 일어나는 일 |
| --- | --- |
| (기본) | 위젯이 잠깐 돌고 스스로 통과, 서버 검증도 통과 |
| `turnstile=block` | 위젯이 사람으로 확인하지 못함. 잠근 채로 남음 |
| `turnstile=interactive` | 체크 상자를 눌러야 통과 |
| `turnstile=reject` | 위젯은 통과하지만 서버 검증에서 실패. 잠근 채로 남음 (개발 서버에서만) |

개발 서버에는 토큰을 검증해 주는 `/api/turnstile/verify` 가 달려 있습니다 (`vite.config.ts`). 빌드한 정적 파일에는
검증할 서버가 없으므로, 검증 주소(`VITE_TURNSTILE_VERIFY_URL`) 없이 빌드하면 위젯의 통과만 믿습니다.
배포본은 아래처럼 따로 띄운 Worker 가 검증합니다.

#### 실제 키로 돌리기

Cloudflare 가 실제로 판정하게 하려면 자기 계정의 키가 필요합니다. 무료 요금제로 됩니다.
GitHub Pages 에 올린 화면은 실제 키로 돕니다. 값은 세 가지이고 두는 곳이 다릅니다.

| 값 | 두는 곳 | 쓰이는 곳 |
| --- | --- | --- |
| 사이트 키 | GitHub 저장소 시크릿 `TURNSTILE_SITEKEY` | 배포 워크플로가 빌드에 넣음. 화면 코드에 실리는 공개 값 |
| 검증 주소 | GitHub 저장소 변수 `TURNSTILE_VERIFY_URL` | 배포 워크플로가 빌드에 넣음. 아래 Worker 의 주소 |
| 비밀 키 | Cloudflare Worker 의 비밀 값 `TURNSTILE_SECRET` | Worker 가 `siteverify` 에 보냄. 저장소, 빌드, GitHub 에는 없음 |

비밀 키는 GitHub 시크릿에 두지 않습니다. GitHub Pages 는 정적 파일만 내주므로 비밀 키를 쓸 곳이 없고, 빌드에 넣으면
화면 코드에 실려 누구나 읽게 됩니다. 그래서 토큰 검증은 Cloudflare Worker 가 맡습니다
(`worker/index.ts`, 하는 일은 `src/server/verifyEndpoint.ts`). 같은 Worker 가 감사 기록(`/audit`)과
패스키 본인 확인(`/presence/…`)도 맡습니다 (아래 해당 절).

- Worker 는 `worker/wrangler.toml` 의 `ALLOWED_ORIGINS` 에 적은 화면에서 온 `POST` 만 받습니다. 다른 출처에는 403 으로 답합니다.
- Cloudflare 의 통과 답에 더해 토큰의 `action` 이 `suspicious-click` 인지, 발급 주소(`hostname`)가 `TURNSTILE_HOSTNAMES` 에
  있는지도 봅니다. 다르면 `action-mismatch`, `hostname-mismatch` 로 거절합니다.
- 위젯의 허용 주소(Cloudflare 의 호스트 이름)에는 배포 주소 하나만 둡니다. 다른 주소에서는 위젯이 뜨지 않습니다.
- 출처 확인은 다른 웹 페이지가 검증 주소를 빌려 쓰는 것을 막을 뿐입니다. 브라우저 밖에서는 출처를 꾸밀 수 있습니다.
  그런 요청을 막는 것은 토큰입니다. 이 위젯이, 허용한 주소에서, 이 용도로 낸 토큰만 통과합니다.

Worker 는 처음 한 번, 그리고 그 코드를 고쳤을 때 올립니다. 비밀 키는 명령이 물어볼 때 넣습니다.

```bash
pnpm dlx wrangler@4 deploy --config worker/wrangler.toml
```

```bash
pnpm dlx wrangler@4 secret put TURNSTILE_SECRET --config worker/wrangler.toml
```

화면은 `main` 에 올리면 `.github/workflows/pages.yml` 이 테스트와 빌드를 거쳐 `gh-pages` 브랜치로 배포합니다.
`scripts/deploy-pages.mjs` 를 손으로 돌리면 키 없이 빌드한 화면이 올라가므로 `--local` 을 붙여야만 돕니다.

#### 로컬에서 실제 키로 돌리기

로컬은 기본으로 시험용 키로 돕니다. 이 저장소의 위젯은 배포 주소만 허용하므로 그 키를 로컬에 넣어도 위젯이 뜨지 않습니다.
로컬에서 실제 판정을 보려면 로컬용 위젯을 따로 만듭니다.

1. Cloudflare 대시보드의 Turnstile 에서 위젯을 만들고 허용 주소에 `localhost` 와 `127.0.0.1` 을 넣습니다.
   운영에 쓰는 위젯에는 로컬 주소를 넣지 않습니다.
2. `.env.example` 을 `.env.development.local` 로 복사해 사이트 키와 비밀 키를 채웁니다.
3. 개발 서버가 스스로 다시 뜨고, 패널의 "Turnstile 키" 가 "실제 키" 로 바뀝니다.

- `.env.development.local` 은 개발 서버만 읽습니다. 빌드에는 실리지 않고, `.gitignore` 로 저장소에서도 빠져 있습니다.
- 비밀 키는 개발 서버의 검증 주소에서만 쓰고 화면 코드에는 들어가지 않습니다. 검증은 Worker 와 같은 기준으로 합니다.
- 키가 한쪽만 있으면 "설정 미완성" 으로 적고 검증을 늘 실패시킵니다. 시험용 키와 실제 키는 서로의 토큰을 거절해서
  섞어 쓸 수 없습니다.
- 실제 키에서는 결과를 고를 수 없습니다. 자동화 브라우저는 봇으로 잡히므로 자동 검사는 시험용 키로 합니다
  (환경 변수를 빈 값으로 주면 파일의 키를 덮어써서 시험용 키로 돕니다: `VITE_TURNSTILE_SITEKEY= TURNSTILE_SECRET= pnpm dev`).

| 환경 변수 | 기본값 | 쓰이는 곳 |
| --- | --- | --- |
| `VITE_TURNSTILE_SITEKEY` | 없음 (시험용 키) | 위젯의 사이트 키. 배포 워크플로는 저장소 시크릿에서 넣음 |
| `VITE_TURNSTILE_VERIFY_URL` | 개발 서버에서는 `./api/turnstile/verify`, 빌드에서는 없음 | 토큰을 검증해 줄 주소. 배포 워크플로는 저장소 변수에서 넣음 |
| `TURNSTILE_SECRET` | 없음 (시험용 키) | 개발 서버가 `siteverify` 에 보내는 비밀 키. 화면 쪽 코드에는 들어가지 않음 |
| `TURNSTILE_HOSTNAMES` | `localhost,127.0.0.1` | 개발 서버가 실제 키일 때 받아들일 토큰의 발급 주소 (쉼표로 구분) |
| `VITE_AUDIT_URL` | 개발 서버에서는 `./api/audit`, 빌드에서는 검증 주소의 `/audit` | 감사 기록을 받는 주소 (아래 "감사 기록 보내기") |
| `VITE_PRESENCE_URL` | 개발 서버에서는 `./api/presence`, 빌드에서는 검증 주소의 `/presence` | 패스키 본인 확인 주소 (아래 "패스키로 본인 확인") |
| `PRESENCE_SECRET` | 없음 (띄울 때마다 새로 만듦) | 개발 서버가 패스키 도전값과 등록 기록을 서명하는 값. 화면 쪽 코드에는 들어가지 않음 |

#### 알아 둘 점

- 사람도 걸립니다. 터치패드의 탭이나 원격 데스크톱처럼 경로 없이 누르는 경우입니다. 그때는 확인을 한 번 거치면 됩니다.
  기록만 하는 것과 달리 수강을 멈추게 하므로, 켜기 전에 수강생에게 알리세요.
- Turnstile 은 브라우저와 방문자가 사람으로 보이는지를 따집니다. 누가 조종하는지는 보지 않습니다.
  실제 키(관리형)로 띄워 봤을 때 로컬의 자동화 브라우저에는 스스로 통과시키지 않고 체크 상자를 냈지만,
  배포본에서 클라우드 에이전트가 조종하는 브라우저는 확인 창이 떠도 곧바로 통과했습니다.
  사람이 쓰던 브라우저를 그대로 조종하는 도구, 체크 상자까지 누르는 도구도 마찬가지로 지나갑니다. 그래서 이 확인은
  에이전트를 "막는 장치" 가 아니라 **멈춰 세우고 기록을 남기는 장치**입니다. 막으려면 아래의 누적 잠금과 본인 확인을 함께 켜세요.
  몇 번 띄웠고 얼마 만에 통과했는지는 서버에서 다른 기록과 함께 보세요.
- 잠금은 페이지 안에만 있습니다. 새로 고치면 풀립니다. 실제로 막으려면 서버가 "확인 대기 중" 을 기억해 두고,
  검증된 토큰이 오기 전에는 진도와 답안을 받지 않아야 합니다.
- 위젯은 `challenges.cloudflare.com` 에서 스크립트와 iframe 을 불러옵니다. 플래그를 켠 때에만 불러옵니다.
  CSP 를 쓰는 화면이면 `script-src` 와 `frame-src` 에 그 주소를 넣어야 하고, 외부 스크립트를 막는 곳
  (Claude 아티팩트 등)에서는 돌지 않습니다. Cloudflare 로 수강생의 브라우저 정보가 가므로 개인정보 처리방침도 확인하세요.

### 의심 누적 잠금과 본인 확인

`lockAfter` 를 켜면 위 표에서 "누적 잠금에 셈" 인 의심이 그 횟수만큼 쌓였을 때 수강을 잠그고 본인 확인을 요구합니다
(`src/player/lock.ts`, `lockOverlay.ts`). 사람 확인(Turnstile)을 통과한 의심도 셉니다. 사람 확인은 브라우저가 사람의
것으로 보이는지만 따져서, 사람이 쓰던 브라우저를 에이전트가 조종하면 그대로 통과하기 때문입니다.

- 잠그면 영상을 멈추고 플레이어를 덮는 창을 띄웁니다. 플레이어를 얼리는 방식은 사람 확인과 같습니다.
  사람 확인 창이 떠 있었으면 거두고 잠금이 자리를 넘겨받습니다.
- 횟수에 닿은 의심에는 사람 확인 대신 잠금이 나섭니다. 그래서 1회로 두면 첫 의심에서 바로 잠겨 사람 확인은 뜨지 않습니다
  (예제 화면은 이 조합일 때 안내를 띄웁니다).
- 본인 확인을 통과하면 풀리고, 보던 중이었으면 이어서 재생합니다. 횟수는 0 부터 다시 셉니다.
- 운영자가 풀어 줄 수도 있습니다 (`ref` 의 `unlock()`, 또는 정책에서 끄기). 이때는 재생을 잇지 않습니다.
- 잠금, 해제, 확인 실패는 `onLock` 으로 알립니다.
- `1` 로 두면 자동화 표시가 있는 브라우저는 열자마자 잠깁니다.

본인 확인 수단은 컴포넌트에 `identity` 로 넘깁니다. 무엇으로 확인할지는 서비스가 정합니다 (패스키, 휴대폰 본인 인증 등).
넘기지 않으면 잠금 창은 운영자에게 문의하라고만 안내합니다.

```tsx
<InteractiveVideoPlayer
  policy={{ ...DEFAULT_POLICY, lockAfter: 3 }}
  identity={{
    label: '패스키로 본인 확인',
    // 서버가 검증한 결과를 돌려준다. 실패하면 message 를 잠금 창에 보인다.
    confirm: async () => ({ success: true }),
  }}
  onLock={(event) => {
    // { kind: 'locked' | 'released' | 'failed', at, ... } 감사 기록용
  }}
/>
```

#### 패스키로 본인 확인

미리보기 화면은 패스키(WebAuthn)로 확인합니다 (`src/demo/passkey.ts`, `src/server/presence.ts`).
패스키 서명은 기기가 지문, 얼굴, 기기 암호로 사람을 확인한 뒤에만 나옵니다. 화면을 보고 눌러 주는 에이전트는
운영체제가 띄우는 그 확인을 대신 통과할 수 없습니다. 브라우저 환경을 보는 사람 확인과 달리 "사람이 손을 댔는가" 를 묻습니다.

1. 수강 전에 패널의 "패스키 등록" 으로 이 기기에 패스키를 만듭니다. 서버가 공개 키를 봉인(서명)해 돌려주고,
   화면은 그 등록 기록을 브라우저에 간직합니다. 잠긴 동안에는 새로 등록할 수 없습니다.
2. 잠기면 "패스키로 본인 확인" 을 누릅니다. 서버가 서명한 도전값을 받아 기기에 넘기고, 기기가 사람을 확인한 뒤 서명합니다.
3. 서버가 등록 기록의 봉인, 도전값의 서명과 만료(2분), 응답을 받은 화면(origin)과 서비스 이름(RP ID),
   기기가 사람을 확인했다는 표시, 서명을 검증합니다. 통과하면 화면이 잠금을 풉니다.

서버 쪽은 저장소 없이 돕니다. 배포본에서는 토큰을 검증하는 그 Worker 가 `/presence/challenge`, `/presence/register`,
`/presence/verify` 로 맡고 (`src/server/presenceEndpoint.ts`, `routes.ts`), 개발 서버에는 같은 코드가 `/api/presence/…` 로 달려 있습니다.

로컬에서는 `pnpm dev` 로 띄우고 <http://localhost:4580/?lock=3> 을 엽니다. 숫자 주소(`127.0.0.1`)는 패스키를
묶을 이름이 될 수 없어서 `localhost` 로 열어야 합니다.

1. 패널의 "의심 누적 잠금" 아래에서 "패스키 등록" 을 누르고 기기의 확인(지문 등)을 마칩니다.
2. "스크립트 클릭 보내기" 를 세 번 누르면 잠깁니다. AI 에이전트에게 플레이어를 조작하게 해도 됩니다.
   빈칸 채우기 문항(0:35)을 연 채로 "빈칸에 스크립트로 답 넣기" 를 누르고 "정답 확인" 을 눌러도 한 번이 세어집니다.
3. "패스키로 본인 확인" 을 누르고 기기의 확인을 마치면 풀립니다. "잠금 풀기 (운영자)" 는 운영자가 풀어 주는 것을 흉내 냅니다.

개발 서버는 서명에 쓰는 비밀 값을 띄울 때마다 새로 만듭니다. 서버를 다시 띄우면 전에 등록한 기록은 받지 않으므로
다시 등록해야 합니다 (`PRESENCE_SECRET` 을 주면 고정됩니다).

배포본의 Worker 에는 비밀 값이 하나 더 필요합니다. 아무 긴 임의 값이면 되고, 화면에 찍지 않고 바로 넣습니다.

```bash
openssl rand -base64 32 | pnpm dlx wrangler@4 secret put PRESENCE_SECRET --config worker/wrangler.toml
```

`worker/wrangler.toml` 의 `PRESENCE_RP_IDS` 는 화면의 호스트 이름과 같아야 합니다. 비밀 값이 없으면 Worker 는
본인 확인을 받지 않고 (`presence-unavailable`), 잠금은 운영자만 풀 수 있습니다.

예제의 본인 확인은 "이 기기 앞에 사람이 있다" 까지만 봅니다. 등록을 수강생에게 묶지 않아서, 스크립트를 실행할 수 있는 쪽은
키를 지어내 등록하고 통과할 수 있습니다. 하지 못하는 것은 아래 "실제 서비스에서 서버가 맡을 일" 에 적었습니다.

### 감사 기록 보내기

의심 입력, 사람 확인, 누적 잠금의 기록은 화면에만 두면 새로 고칠 때 사라지고, 화면 쪽 스크립트가 지울 수도 있습니다.
미리보기 화면은 일어날 때마다 서버로 보냅니다 (`src/demo/audit.ts`, 받는 쪽은 `src/server/auditEndpoint.ts`).

- 보내는 것은 `onSuspicion`, `onChallenge`, `onLock` 이 알린 내용과, 감시 설정(주소 플래그)이 바뀐 때입니다.
  한 번 연 화면의 기록은 임의로 만든 묶음 번호(`session`)로 묶입니다. 감시를 꺼 둔 화면은 아무것도 보내지 않습니다.
- 받는 쪽은 허용한 화면에서 온 것만 받고, 정해 둔 모양(종류, 짧은 글, 수, 참거짓)으로 다듬어 남깁니다.
- 개발 서버는 받은 기록을 터미널에 `[audit]` 으로 찍습니다. 배포본의 Worker (`/audit`)는 `console.log` 로 남기고,
  Cloudflare 대시보드의 Worker > Logs 에서 봅니다
  ([Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)).
  보관 기간과 하루 한도는 요금제를 따릅니다.
- 패스키 등록과 본인 확인의 결과는 Worker 가 검증한 그 자리에서 스스로 남깁니다 (`type` 이 `presence`).
  화면이 보낸 기록과 달리 화면에서 꾸며 낼 수 없습니다.

화면이 보내는 기록은 화면 쪽 스크립트가 막거나 꾸며 낼 수 있습니다. 그래서 기록이 없다는 것이 깨끗하다는 뜻은 아닙니다.
예제에는 로그인이 없어서 누구의 기록인지도 모릅니다. 그래서 이 기록으로 판정하거나 잠그지 않습니다.

### 에이전트에게 어디까지 통하는가

로컬에서 조작 방식별로 재 본 결과입니다.

| 조작 방식 | 결과 |
| --- | --- |
| 스크립트로 단추를 누름 (`element.click()`) | `scripted` 로 잡음 |
| 스크립트로 영상을 재생시킴 (`video.play()`) | `no-input-play` 로 잡음 |
| 스크립트로 문항을 열고 답을 넣어 채점 | `scripted`, `no-input-answer` 로 잡음 |
| 스크립트로 빈칸의 값을 직접 넣고 채점 | `silent-text` 로 잡음 |
| 자동화 도구로 빈칸에 글을 한 번에 넣음 (Playwright 의 `fill`) | `inserted-text` 로 잡음 |
| 자동화 도구로 한글을 한 글자씩 넣음 (Playwright 의 `keyboard.type`) | `uncomposed-hangul` 로 잡음 |
| 자동화 도구로 영문을 지연 없이 침 (Playwright 의 `pressSequentially`) | `fast-keys` 로 잡음 |
| 같은 타이핑에 일정한 지연을 줌 | `regular-keys` 로 기록만 함 |
| 빈칸에 붙여 넣음 | `pasted-text` 로 기록만 함 |
| 한글 자판의 조합 과정을 흉내 내며 넣음 (CDP 의 `Input.imeSetComposition`) | 잡지 못함 |
| 움직임 없이 좌표만 누름 (Claude 데스크톱 앱의 내장 브라우저를 에이전트가 조작) | `pathless` 로 잡음. 세 번 누르자 잠김 |
| 올려놓기를 한 다음 누름 (Playwright 의 `hover` 뒤 `click`), 건너뛴 뒤 두 걸음만 보태고 누름 | `pathless` 로 잡음 |
| 똑같은 걸음의 직선으로 옮겨 가서 누름 (Playwright 의 `mouse.move` 에 `steps`) | `robotic` 으로 잡음 |
| 자동화 표시가 있는 브라우저, 헤드리스 브라우저 | `webdriver`, `headless`, `software-gpu` 로 잡음 |
| 속도를 바꾸고 흔들리는 경로를 만들어 옮겨 가서 누름 | 잡지 못함 |
| 화면을 연 뒤의 첫 클릭 | 판단하지 않음 (포인터가 어디 있었는지 모름) |

- 잡는 것은 사람 손답지 않은 입력입니다. 사람 손을 잘 흉내 내는 도구는 지나갑니다. 감지는 멈춰 세울 계기를 만들고,
  막는 것은 그 뒤의 본인 확인입니다.
- 화면을 보고 누르는 에이전트는 패스키 확인을 통과하지 못합니다. 지문, 얼굴, 기기 암호의 확인은 브라우저 밖에서 일어납니다.
  다만 사람이 곁에서 확인만 대신 해 주면 통과합니다. 본인 확인이 보증하는 것은 사람이 자리에 있다는 데까지입니다.
- 클라우드에서 도는 에이전트의 브라우저와, 브라우저 확장 프로그램으로 조종하는 에이전트는 재 보지 못했습니다.

### 실제 서비스에서 서버가 맡을 일

이 예제는 화면과 무료 Cloudflare Worker 하나로 확인할 수 있는 데까지만 만들었습니다. 아래는 LMS 백엔드가 있어야 하는 일입니다.
만들지 않았고, 실제로 쓸 때 필요합니다.

| 할 일 | 까닭 | 지금 예제는 |
| --- | --- | --- |
| 의심 횟수와 잠금 상태를 수강생별로 서버에 저장 | 화면에서 세면 새로 고칠 때 0 이 되고 스크립트로 지울 수 있음 | 화면의 메모리에서만 셈. 새로 고치면 풀림 |
| 잠긴 동안 진도와 답안을 받지 않기 | 화면의 잠금 창은 스크립트로 걷어 낼 수 있음 | 화면만 잠금 |
| 패스키 등록을 수강생 계정에 묶기 (본인 인증을 마친 수강 신청 때 등록) | 아무나 새 키를 등록할 수 있으면 스크립트가 키를 지어내 통과함 | 등록 기록을 브라우저에 맡김. 누구든 등록할 수 있음 |
| 도전값을 한 번만 쓰게 하기 | 가로챈 응답을 다시 내는 것을 막음 | 2분 안에는 다시 낼 수 있음 |
| 본인 확인 통과를 서버의 잠금 해제로 잇기 | 화면이 통과를 스스로 판단하면 건너뛸 수 있음 | 화면이 답을 듣고 스스로 품 |
| 감사 기록을 로그인한 수강생의 기록으로 받고 요청 수를 제한하기 | 누구의 기록인지 알아야 쓸 수 있고, 지금은 브라우저 밖에서 출처를 꾸며 기록을 밀어 넣을 수 있음 | 임의로 만든 묶음 번호뿐. 제한 없음 |
| 진도 판정 (서버 시계로 잰 경과 시간과 시청 구간을 맞춰 보기) | 화면이 보낸 진도는 꾸며 낼 수 있음 | `onProgress` 로 알리기만 함 |
| 접속 정보 확인 (데이터센터 IP, 한 계정의 동시 접속) | 클라우드 에이전트는 수강생의 자리가 아닌 곳에서 접속함 | 없음 |
| 행동 패턴 분석과 사후 감사 (응답 시간 분포, 의심 기록, 시청 구간을 함께 보기) | 신호 한 건으로는 판정할 수 없음 | 없음 |
| 수강생 고지와 개인정보 처리 | 입력을 지켜보고 기기 인증을 요구함 | 화면의 안내 문구뿐 |

### 한계

- 전부 브라우저 안에서 도는 검사라 **억제 수단**입니다. 스크립트를 고치면 우회할 수 있습니다.
  수료 판정은 서버에서 하세요. `onProgress` 로 받은 진도를 주기적으로 보내고, 서버 시계로 잰 경과 시간보다
  진도가 빠르면 의심하는 식입니다. `watchedRanges` 도 브라우저가 보낸 값이므로 같은 방식으로 맞춰 봐야 합니다.
- 시청 구간과 막은 조작 기록은 페이지 안에만 있습니다. 새로 열면 0 부터 다시 셉니다.
  이어서 세려면 서버에 저장해 둔 구간과 합쳐야 합니다 (`addRanges` 를 그대로 쓸 수 있습니다).
- `<video>` 요소 감시와 문항 풀이 확인은 HTML5 영상일 때만 됩니다. 유튜브 영상은 H5P 자체 기능과 CSS 만 적용됩니다.
- LMS 에 올린 `.h5p` 에는 이 컴포넌트가 없습니다. 거기서는 `h5p-content/content.mjs` 의
  `override.preventSkippingMode` (`none`, `forward`, `both`) 만 먹습니다. 배속 제한과 버튼 숨김은 H5P 옵션에 없습니다.
- "다시 시도" 와 "해답 보기" 는 버튼을 CSS 로 감출 뿐입니다. LMS 업로드본까지 확실히 없애려면
  `content.mjs` 에서 문항의 `enableRetry`, `enableSolutionsButton` 을 끄세요.
- 문제 풀이 기록은 페이지 안에만 있습니다. 새로 열면 처음부터 다시 풀어야 합니다 (이어 보기를 붙이지 않았습니다).
  LMS 업로드본에서는 문항의 `adaptivity.requireCompletion` 이 비슷한 일을 하는데, 이쪽은 만점을 받아야 넘어갑니다.
- `preventSkippingMode`, `maxTimeReached`, `interactions`, `controls.$slider` 같은 Interactive Video 내부 속성에 기대고 있습니다.
  1.27 기준이므로 라이브러리 버전을 올릴 때 다시 확인해야 합니다.

### 전체 화면

브라우저의 Fullscreen API 를 씁니다. 요청에 답하지 않는 환경(앱 안의 웹뷰 일부)에서는 H5P 가 전체 화면에
들어간 줄 알고 플레이어가 찌그러지므로, 0.7초 안에 적용되지 않으면 브라우저 창을 가득 채우는 방식으로
바꿉니다 (`src/player/fullscreenFallback.ts`). Fullscreen API 가 아예 없는 iPhone Safari 에서는 H5P 가
원래 창 채우기 방식을 씁니다.

### 문항 대화상자

정책과 상관없이 늘 적용합니다 (`src/player/questionDialog.ts`).

- 문항이 대화상자보다 길면 안쪽이 스크롤되는데, "정답 확인" 단추 줄은 늘 대화상자 아래에 붙어 보입니다.
  휴대폰에서는 대화상자가 영상 크기를 넘지 못해, 손대지 않으면 단추가 스크롤해야 나오는 곳으로 밀립니다.
- 기기를 돌리거나 창 크기를 바꾸거나 전체 화면에서 나와도 열어 둔 문항이 닫히지 않습니다.
  고른 답과 채점 결과도 그대로입니다. 넓은 화면에서 영상 위에 펼쳐지는 문항은 좁아지면 대화상자로 이어서 열립니다.

## 폴더 구조

```text
src/player/               자체 서비스로 가져갈 부분
  InteractiveVideoPlayer.tsx  React 컴포넌트
  policy.ts                   정책 타입, 기본값, 주소 플래그 읽고 쓰기
  policyController.ts         정책을 H5P 인스턴스에 적용
  seekGuard.ts                <video> 탐색 감시 (순수 로직)
  answerGate.ts               문제 풀이 확인 (순수 로직)
  watchLog.ts                 실제 시청 구간, 시청 시간, 시청률 (순수 로직)
  suspicion.ts                자동 조작 의심 판단 (순수 로직)
  typing.ts                   글을 적는 문항의 입력 판단: 제출 때 대조, 입력의 모양, 키 간격 (순수 로직)
  suspicionWatch.ts           수강 화면의 입력, 브라우저 환경, 문항 상태를 그 판단에 전하기
  challenge.ts                사람 확인의 단계 (순수 로직)
  challengeOverlay.ts         사람 확인 창 (의심스러운 클릭이 잡히면 Turnstile 을 띄움)
  releaseNotice.ts            확인을 마친 뒤, 확인 전에 누른 것은 적용되지 않았다는 안내
  lock.ts                     의심 누적 잠금의 횟수와 단계 (순수 로직)
  lockOverlay.ts              잠금 창과 본인 확인의 진행
  freeze.ts                   확인하거나 잠근 동안 플레이어 얼리기
  turnstile.ts                Cloudflare Turnstile 스크립트 불러오기
  questionDialog.ts           문항 대화상자 손질 (단추 줄 고정, 화면이 바뀌어도 유지)
  contentOverride.ts          화면에서 만든 문항 내용을 h5p-standalone 에 넘기기
  fullscreenFallback.ts       전체 화면 보완
src/server/               화면이 부르는 서버 쪽 (백엔드가 할 일의 예시). 표준 Request, Response 만 써서 어디서든 돈다
  siteverify.ts               Turnstile 토큰을 서버에서 검증, 시험용 키와 실제 키 가리기
  verifyEndpoint.ts           허용한 화면에서 온 토큰만 받아 검증하는 주소
  auditEndpoint.ts            화면이 보내는 감사 기록을 다듬어 남기는 주소
  presence.ts                 패스키(WebAuthn) 등록과 본인 확인의 검증 (순수 로직)
  presenceEndpoint.ts         그 검증을 내놓는 주소 (도전값, 등록, 확인)
  routes.ts                   위 주소들을 경로로 나누기
  http.ts, base64url.ts       함께 쓰는 요청 처리와 바이트 표기
  fakeAuthenticator.ts        테스트용. 패스키를 가진 기기와 브라우저 흉내
worker/                   위 주소들을 Cloudflare Worker 로 띄우는 진입 파일과 설정
src/quiz/draw.ts          문제 은행에서 뽑기, 뽑은 문항을 콘텐츠에 끼우기 (순수 로직, 서버에서도 쓸 수 있음)
src/demo/                 미리보기 화면 (수강 화면 모양의 안내, 제어 패널, 문항 구성표, 점수, xAPI 기록)
  lessonNotes.ts              안내 카드 문구를 정책에서 만드는 곳 (순수 로직)
  passkey.ts                  패스키 본인 확인의 화면 쪽 (기기를 불러 서명받고 서버에 검증 요청)
  audit.ts                    의심, 사람 확인, 잠금 기록을 서버로 보내기
  useLessonContent.ts         content.json, lesson.json 에서 제목, 소개, 문항 목록, 차시, 출처 읽기
src/App.tsx               미리보기 화면 조립
h5p-content/content.mjs   퀴즈 내용. 문항, 시점, 좌표, 영상 파일, 화면에 적을 차시와 출처를 여기서 고친다
h5p-content/l10n-ko.mjs   버튼, 피드백 같은 화면 문자열 보정
h5p-content/captions.ko.vtt  자막
scripts/fetch-assets.mjs  외부 자산 내려받기 (H5P 라이브러리, 영상, 글꼴)
scripts/build-h5p.mjs     패키지 조립과 .h5p 압축, lesson.json 만들기
scripts/pack.mjs          어느 콘텐츠 묶음을 읽고 어디에 만들지 (LMS_PACK)
scripts/deploy-pages.mjs  dist/site 를 gh-pages 브랜치로 배포 (배포 워크플로가 돌림)
scripts/stage-artifact.mjs  재생에 필요한 파일만 추려 dist/artifact 에 담기
.github/workflows/pages.yml  main 에 올리면 테스트, 빌드 후 GitHub Pages 로 배포
vendor/                   내려받은 라이브러리와 영상 (git 제외)
public/                   build-h5p 가 만든 것 (git 제외)
private/                  공개하지 않는 콘텐츠 묶음. 결과도 이 안에만 만든다 (git 제외)
dist/                     빌드 결과 (git 제외)
```

## 자체 서비스에 붙이기

`src/player/` 폴더와 `h5p-standalone` 패키지를 가져가고, `public/h5p/` 와 `public/player/` 를 정적 파일로 내주면 됩니다.

```tsx
import { InteractiveVideoPlayer } from './player/InteractiveVideoPlayer.tsx';
import { DEFAULT_POLICY } from './player/policy.ts';

<InteractiveVideoPlayer
  h5pPath="./h5p" // 풀어 놓은 .h5p 폴더
  playerPath="./player" // h5p-standalone 의 frame.bundle.js, styles/
  policy={{ ...DEFAULT_POLICY, seek: 'watched', maxSpeed: 1.5, requireAnswer: true, pauseWhenHidden: true }}
  onXapi={(statement) => {
    // 서버로 보내 성적으로 저장한다
  }}
  onProgress={({ currentTime, maxReached, watchedSeconds, watchedRanges, completionRate, duration }) => {
    // 진도 저장. 1초에 한 번쯤 불린다. 이수 판정에는 maxReached 말고 watchedRanges, completionRate 를 쓴다
  }}
  onBlocked={(attempt) => {
    // 정책 때문에 막거나 되돌린 조작 (감사 기록용)
  }}
  onSuspicion={(suspicion) => {
    // 자동 조작으로 의심되는 입력. policy 의 detectAutomation 이나 challengeSuspicious 가 켜져 있을 때만 불린다
  }}
  // challenge={{ sitekey, verify }} onChallenge={...} // 의심스러운 클릭에 사람 확인 (위의 해당 절)
  // identity={{ confirm }} onLock={...} // 의심 누적 잠금을 푸는 본인 확인 (위의 해당 절)
  // content={뽑은문항으로바꾼내용} // content.json 대신 쓸 내용. 바뀌면 플레이어를 다시 만든다
/>;
```

`ref` 로 `jumpTo(초)` 를 부를 수 있습니다. 정책이 허용하지 않는 이동이면 `false` 를 돌려줍니다.
`unlock()` 은 운영자가 누적 잠금을 풀어 줄 때 부릅니다.
H5P 는 영상이 화면 밖으로 완전히 나가면 재생을 멈추므로, 영상을 화면에 들인 뒤에 불러야 합니다.

화면에 맞춰 모양을 바꾸는 옵션도 있습니다.

- `frame={false}` 는 플레이어 아래에 H5P 가 붙이는 막대(이용 권한 버튼)를 없앱니다.
- `frameCss="..."` 는 iframe 안에 CSS 를 넣습니다. 미리보기 화면은 `src/demo/playerTheme.ts` 로
  조작 막대와 버튼 색, 글꼴을 바깥 화면에 맞춥니다. Interactive Video 1.27 의 클래스 이름에 기대므로
  라이브러리 버전을 올리면 다시 확인해야 합니다.

미리보기 화면의 글꼴은 Pretendard 입니다. `pnpm assets` 가 `public/fonts/pretendard/PretendardVariable.woff2` 로 받아 두고,
없으면 시스템 글꼴로 보입니다. 글꼴 파일은 소스 브랜치에 넣지 않습니다 (`.gitignore`).
React 를 쓰지 않는다면 `policyController.ts` 의 `attachPolicyController({ iframe, instance, policy })` 를
h5p-standalone 이 만든 iframe 에 직접 붙여도 됩니다.

xAPI 문장을 받을 때 알아 둘 점입니다.

- 문항을 채점하면 `answered`, 제출 화면에서 답안을 제출하면 `completed` 가 옵니다.
  `completed` 의 `result.score` 가 전체 점수입니다 (`raw` 와 `max`, 안 푼 문항 포함 만점 기준).
- 문항은 `object.id` 끝의 `?subContentId=...` 로 구분합니다.
- 단일 선택 묶음과 요약은 안에 든 낱개 질문도 따로 `answered` 를 냅니다. 묶음 점수에 이미 들어 있으므로
  합산하면 중복입니다. `context.contextActivities.parent[0].id` 에 `subContentId` 가 있으면 낱개 질문입니다
  (`src/demo/xapi.ts`).
- 이어 보기(상태 저장)는 이 예제에 넣지 않았습니다. h5p-standalone 의 `contentUserData`, `saveFreq` 옵션으로 붙입니다.

## 콘텐츠 고치기

`h5p-content/content.mjs` 의 `interactions` 배열이 영상 위에 뜨는 문항 목록입니다. 문항 하나의 뼈대는 이렇습니다.

```js
{
  duration: { from: 12.5, to: 15 }, // 떠 있는 구간 (초)
  x: 6, y: 60,                      // 영상 왼쪽 위 기준 위치 (%)
  displayType: 'button',            // 'button' 또는 'poster'
  pause: true,                      // 나타날 때 영상을 멈춤
  label: '<p>문제 1</p>',
  action: await h.sub('H5P.MultiChoice', 'q1-which-fruit', '손질하는 과일', {
    question: '<p>...</p>',
    answers: [{ text: '<div>딸기</div>', correct: true }],
  }),
}
```

`h.sub(라이브러리, id, 제목, params)` 는 빌드 스크립트가 주는 도우미로, 세 가지를 대신합니다.

- 라이브러리 버전 문자열을 내려받은 묶음에서 찾아 넣습니다 (`H5P.MultiChoice 1.16`).
- `id` 에서 `subContentId` 를 만들어 빌드할 때마다 같은 값이 나오게 합니다. xAPI 에서 문항을 구분하는 키입니다.
- 그 라이브러리의 한국어 화면 문자열을 채웁니다.

화면 문자열은 플레이어가 아니라 콘텐츠 안에 들어갑니다. 빌드가 각 라이브러리의 `semantics.json` 에서
공통(`common`) 필드를 찾아 `language/ko.json` 번역으로 채우고, 번역이 빠졌거나 어색한 것만
`h5p-content/l10n-ko.mjs` 로 덮어씁니다.

### 영상과 문제를 통째로 바꿀 때

| 바꿀 것 | 고칠 곳 |
| --- | --- |
| 영상 파일 | `content.mjs` 의 `meta.video` (`from` 은 `h5p-content/` 기준 경로, `to` 는 패키지 안의 이름) |
| 문항, 시점, 책갈피, 제출 화면 시점 | `h5p-content/content.mjs` |
| 제목, 시작 화면 소개 | `content.mjs` 의 `meta.title`, `startScreenOptions.shortStartDescription` |
| 자막 | `h5p-content/captions.ko.vtt` |
| 영상 출처 표기 | `content.mjs` 의 `videoCopyright`, `meta.licenseExtras`, `meta.lesson.credit` (화면 아래) |
| 교시, 차시 표기 | `content.mjs` 의 `meta.lesson.order` |
| 문제 은행 | `content.mjs` 의 `createPool` (위의 "문제 은행과 무작위 출제") |

미리보기 화면의 제목 막대, "교육 내용" 카드(제목, 소개, 영상 길이, 문제 수와 유형), 문항 구성표는
`content.json` 에서 읽으므로 따로 고칠 것이 없습니다. 필독사항과 조작 주의 문구는 영상이 아니라 정책을 따릅니다.

### 공개하면 안 되는 영상과 문항

저장소에 올리면 안 되는 영상이나 문항은 묶음을 따로 둡니다. `private/` 는 `.gitignore` 에 들어 있습니다.

```text
private/이름/
  content.mjs   h5p-content/content.mjs 와 같은 모양 (meta, createContent, 필요하면 createPool)
  lesson.mp4    meta.video.from 으로 가리키는 영상
  .build/       빌드 결과 (public, site, artifact). 전부 이 안에만 만든다
```

환경 변수 `LMS_PACK` 으로 묶음을 고릅니다 (`scripts/pack.mjs`).

```bash
LMS_PACK=private/이름 pnpm dev        # 그 묶음으로 미리보기
LMS_PACK=private/이름 pnpm artifact   # private/이름/.build/artifact/ 에 올릴 묶음 만들기
```

이렇게 만든 것은 `public/` 이나 `dist/site` 에 섞이지 않고, `private/` 는 저장소에 없으므로 배포 워크플로에도 들어가지 않습니다.
다른 묶음에서는 `.h5p 내려받기` 단추와 저장소 링크가 기본으로 빠집니다. `meta.lesson.blurb` 를 적으면
`pnpm artifact` 가 아티팩트 소개 글로 씁니다.

## 만들면서 확인한 동작

- 인터랙션은 `duration.to` 가 속한 초가 끝날 때 사라집니다 (`to: 60` 이면 1:01 에 사라짐).
  같은 자리에 놓은 문항끼리는 구간을 1초 이상 띄워야 겹치지 않습니다.
- Interactive Video 의 내장 요약(`summary`)은 끝나기 몇 초 전에 버튼만 뜨고 영상을 멈추지 않아 놓치기 쉽습니다.
  그래서 요약도 일반 인터랙션으로 넣고 내장 요약은 비워 두었습니다.
- 제출 화면 시점이 영상 끝에서 1초 안쪽이면 영상이 끝났을 때 뜹니다.
- 문항의 `duration.to` 가 영상 길이를 초 단위로 내린 값을 넘으면, Interactive Video 가 그 문항의 구간을 길이는 둔 채
  통째로 앞으로 당깁니다 (182.997초 영상에서 `{ from: 180, to: 183 }` 은 2:59 에 뜹니다).
  영상 끝에 두는 문항은 `to` 를 그 값 이하로 적어야 적은 시각에 뜹니다.
- 캡처 단계로 듣는 `pointerleave` 는 안쪽 요소를 떠날 때마다 불립니다 (번지지 않는 이벤트라도 캡처는 거칩니다).
  문서 전체를 떠났는지는 `event.target` 으로 가려야 합니다.
- 제출 화면은 문항을 하나라도 풀었을 때만 저절로 뜹니다. 하나도 안 풀었으면 조작 막대의 별 버튼으로 엽니다.
- Vite 개발 서버는 `public/` 의 파일 목록을 기억해 둡니다. 서버를 띄워 둔 채 `pnpm h5p` 로 `public/` 을 다시 만들면
  있는 파일인데도 `index.html` 을 내주는 일이 있고, 그러면 플레이어가 `library.json` 을 읽다 멈춥니다. 서버를 다시 띄우세요.
- 자막 경계와 되돌아가기 시점이 정확히 겹치면 앞 자막이 지워지지 않고 남는 경우가 있어, 경계를 조금씩 띄웠습니다.
- 자막 트랙이 있으면 플레이어가 첫 트랙을 기본으로 켭니다.
- H5P 의 `EventDispatcher.off()` 는 iframe 쪽 `Function` 으로 `instanceof` 검사를 합니다. 바깥 창에서 만든 함수를
  넘기면 `listener must be a function` 오류가 납니다 (`on()` 은 `typeof` 검사라 괜찮습니다).
  바깥에서 붙인 리스너는 떼지 말고, 플래그로 꺼 두어야 합니다.
- Interactive Video 가 탐색 막대 위에 띄우는 안내(`showPreventSkippingMessage`)는 자막에 가립니다.
  문제 풀이 안내는 그래서 영상 위쪽에 따로 띄웁니다.
- 그 안내는 처음 띄울 때의 문구로 만들어 두고 계속 재사용하며, 화면 읽기용 사본을 탐색 막대 안에 남깁니다.
  탐색 방식을 바꿔도 예전 문구("앞으로 건너뛰기가 꺼져 있습니다")가 남으므로, 방식이 바뀔 때 지워서 새로 만들게 합니다.
- Interactive Video 는 좁은 화면용 배치와 넓은 화면용 배치를 오갈 때(틀 너비가 글자 크기의 30배), 그리고
  전체 화면에서 나올 때 열려 있는 문항 대화상자를 닫습니다. 문항을 열 때 재생 중이었다면 영상까지 다시 틉니다.
  꼭 풀어야 하는 문항(`adaptivity.requireCompletion`)일 때만 닫지 않는데, 컴포넌트가 그 길을 타게 합니다.
- 문항 틀(`.h5p-dialog-interaction`)은 `overflow: hidden` 이라 그 안에서는 `position: sticky` 가 대화상자의
  스크롤을 따르지 못합니다. `overflow: clip` 으로 바꿔야 단추 줄이 붙습니다.
- Interactive Video 의 틀은 내용이 7px 넘쳐서, 문항을 닫은 뒤 그만큼 위로 밀려 아래에 검은 띠가 생기곤 합니다.
  컴포넌트가 밀리지 않게 붙잡아 둡니다.

## 검증 범위

- 단위 테스트 284개: 정책 읽고 쓰기, 탐색 감시, 문제 풀이 확인, 시청 구간 집계, 안내 문구 생성, xAPI 점수 집계,
  자동 조작 의심 판단, 빈칸 입력 판단, 사람 확인의 단계와 토큰 검증, 누적 잠금의 횟수와 단계, 패스키 등록과 본인 확인의 검증
  (키를 만들어 서명하는 가짜 기기로 처음부터 끝까지), 감사 기록 다듬기, 서버 주소들의 요청 처리, 문제 은행 뽑기, 문항 내용 넘기기.
- 헤드리스 Chromium 으로 개발 서버와 배포용 빌드를 각각 돌려 확인한 것: 세 가지 탐색 방식, 탐색 막대와
  `video.currentTime` 직접 변경 차단, 배속 제한, 자막과 전체 화면 버튼 켜고 끄기, 전체 화면 들어가고 나오기,
  객관식 풀이와 점수판, 답안 제출, 주소 플래그, 모바일 폭.
- 문항 플래그도 같은 방식으로 확인했습니다: 문제를 풀지 않고 재생하거나 건너뛸 때
  막는지, 여섯 문항을 모두 풀면 한 번도 막히지 않고 제출 화면까지 가는지, 2배속과 영상이 끝난 상태에서도
  막는지, 탐색 잠금이나 본 곳까지만과 함께 켰을 때, 오답 뒤 진행, "다시 시도" 와 "해답 보기" 숨김,
  실제 오른쪽 클릭(조작 막대, 문제 버튼, 문항 창, 바깥 화면), 안내 문구가 플래그를 따라 바뀌는지.
  제어기를 붙였다 뗀 뒤 오류나 남은 제한이 없는지는 개발 서버에서만 확인했습니다.
- 진도와 기록: 건너뛴 구간이 실제 시청 시간에서 빠지는지, 탐색 막대로 막힌 이동과 재생 위치 직접 변경이
  각각 기록되는지, 탐색 제한을 푼 뒤 안내 문구가 남지 않는지.
- 문항 대화상자: 375px 폭에서 "정답 확인" 단추가 스크롤 없이 보이는지, 가로와 세로를 오가도 문항과 고른 답,
  채점 결과가 남는지, 영상 위에 펼쳐지는 문항이 좁아지면 대화상자로 이어지는지, 전체 화면에서 나와도 열려 있는지.
  화면 크기는 창 크기를 바꿔 흉내 냈고, 실제 휴대폰을 돌려 보지는 못했습니다.
- 자동 조작 의심 기록: 꺼 두면 아무것도 적지 않는지, 켜면 자동화 브라우저의 환경, 스크립트 클릭, 경로 없는 클릭,
  똑같은 걸음의 직선 경로, 입력 없는 재생과 채점, 1.5초 안의 채점을 적는지, 속도가 바뀌고 흔들리는 경로로 옮겨 가서 누른 클릭,
  같은 자리를 다시 누른 클릭, 키보드 조작, 바깥 화면의 이동 단추로 시작한 재생은 적지 않는지.
  올려놓은 다음 누른 클릭과 건너뛴 뒤 두 걸음만 보탠 클릭은 적는지도 보았습니다.
  헤드리스 Chromium(Playwright)과, Claude 데스크톱 앱의 내장 브라우저를 에이전트가 좌표로 누르는 경우로 확인했습니다.
  실제 사람의 마우스 궤적, 키보드의 미디어 키, 보조 기기를 쓰는 사람이 얼마나 걸리는지, 클라우드에서 도는 에이전트와
  브라우저 확장 프로그램으로 조종하는 에이전트가 걸리는지는 확인하지 못했습니다.
- 빈칸 입력 감지: 헤드리스 Chromium 으로 개발 서버에서 확인했습니다. 사람처럼 간격을 바꿔 가며 친 영문, 앞뒤 공백을
  문항이 다듬어 쓴 답, 다시 풀기 뒤의 입력, 조합을 거친 한글은 적지 않는지, 값을 직접 넣은 것(누름, Enter, 채점을 직접 부름),
  스크립트가 만든 `input`, `fill`, 조합 없는 한글, 지연 없는 타이핑과 일정한 지연의 타이핑, 붙여넣기, Tab 을 몰아 누른 것을
  종류대로 적는지, 잠금 횟수에 세는 것과 세지 않는 것을 가르는지, 터치 기기 흉내에서는 모양 검사를 건너뛰는지.
  조합 입력은 브라우저의 조합 처리 경로를 CDP 로 불러 흉내 낸 것입니다. 실제 한글 자판, Safari 와 Firefox, 실제 휴대폰 자판,
  음성 입력, 사람이 실제로 얼마나 걸리는지는 확인하지 못했습니다.
- 누적 잠금: 정한 횟수에서 잠기고 그 전에는 잠기지 않는지, 잠긴 동안 스크립트 클릭, 직접 재생, 바깥의 이동 단추가 먹지 않는지,
  운영자 해제와 정책에서 끄기, 해제 뒤 다시 세는지, 사람 확인을 통과한 의심도 세는지, 사람 확인이 떠 있는 동안 횟수가 차면
  잠금이 넘겨받는지, 자동화 표시가 있는 브라우저가 1회 설정에서 열자마자 잠기는지.
- 패스키 본인 확인과 감사 기록: Chromium 의 가상 인증 기기로 개발 서버에서 확인했습니다. 등록, 잠금, 본인 확인으로 풀고
  이어서 재생, 기기가 사람을 확인하지 못했을 때와 등록이 없을 때 잠긴 채로 남는지, 새로 고쳐도 등록이 남는지,
  숫자 주소에서 쓸 수 없다고 알리는지, 서버가 지어낸 서명과 봉인을 거절하는지, 기록이 일어난 대로 서버에 가는지.
  Worker 는 로컬 런타임(`wrangler dev`)과 배포한 주소 양쪽에 같은 요청을 보내 ES256 과 RS256 의 등록과 확인, 다른 키의 서명과
  사람을 확인하지 않은 응답의 거절, 봉인을 바꾼 등록 기록의 거절, 감사 기록, 출처 확인까지 보았습니다.
  실제 기기의 지문이나 얼굴 확인, Safari 와 Firefox 는 확인하지 못했습니다.
- 사람 확인: 동작은 Cloudflare 의 시험용 키로 개발 서버에서 확인했습니다. 스크립트 클릭과 경로 없는 클릭에 창이 뜨고
  그 클릭이 먹지 않는지, 사람처럼 누른 클릭에는 뜨지 않는지, 통과하면 서버 검증을 거쳐 풀리고 재생 중이었으면
  이어지는지, 위젯 실패, 서버 거절, 검증 서버 장애, 확인 도구를 불러오지 못한 경우에 잠근 채로 남는지,
  잠긴 동안 스크립트 클릭, 키 입력, 직접 재생, `jumpTo` 가 먹지 않는지, 전체 화면과 320px, 390px 폭에서 창이 다 보이는지.
  통과한 뒤와 패스키로 푼 뒤에 안내가 뜨고 잠시 뒤 사라지는지, 다시 걸리거나 운영자가 풀었을 때는 뜨지 않는지도 보았습니다.
  실제 키로는 위젯이 localhost 에서 뜨는 것, 자동화 브라우저에 체크 상자를 내는 것, 서버가 실제 비밀 키로 가짜 토큰을
  거절하는 것까지 확인했습니다. 체크 상자를 직접 눌러 통과한 뒤의 서버 검증, 원격 조종 도구나 화면을 보고 누르는
  AI 에이전트가 실제로 걸리는지는 확인하지 못했습니다.
- 문제 은행: 문제 은행이 있는 묶음(구간 4개, 문제 22개, 유형 5가지)으로 확인했습니다. 새로 고칠 때마다 구성이 바뀌는지,
  한 번에 나오는 유형이 겹치지 않는지, `?seed=` 로 같은 구성이 다시 나오는지, "다시 뽑기" 뒤에 플레이어가 하나만 남는지,
  22개 문제를 모두 영상에서 열어 정답을 넣으면 만점이 나오는지, 마지막 문제 뒤에 제출 화면이 뜨는지.
  그 묶음은 공개하지 않는 영상이라 저장소에는 없습니다.
- "다른 탭으로 가면 멈춤" 은 `visibilitychange` 를 흉내 내서 확인했습니다. 실제 탭 전환으로는 확인하지 못했습니다.
- React 로 옮기기 전에 모든 문항의 정답과 오답 채점, 한글 입력, 마우스 끌어다 놓기를 확인했고,
  과일 예제의 문항은 그때와 같습니다. 옮긴 뒤에는 객관식과 제출만 다시 풀어 보았습니다.
- Safari, Firefox 와 실제 LMS 에 `.h5p` 를 올려 보는 검증은 하지 않았습니다.
  패키지에는 편집기 의존 라이브러리까지 넣어, 라이브러리가 설치되지 않은 LMS 에서도 올라가도록 했습니다.

## 출처와 라이선스

- 영상: "Berry Smoothie" by Joanna Siemek, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/),
  <https://vimeo.com/68264542>. h5p.org 의 공식 Interactive Video 예제가 쓰는 영상입니다.
  콘텐츠 메타데이터에 출처를 넣어 플레이어의 "이용 권한" 버튼에 표시됩니다.
- H5P 라이브러리: H5P Hub 공식 배포본 (<https://api.h5p.org/v1/content-types/H5P.InteractiveVideo>).
  패키지에 든 53개 가운데 `library.json` 기준 MIT 32개, GPL3 1개, 퍼블릭 도메인 1개이고
  나머지 19개는 표기가 없습니다. 재배포하기 전에 각 폴더의 라이선스 파일을 확인하세요.
- 플레이어: [h5p-standalone](https://github.com/tunapanda/h5p-standalone) 3.8.2, MIT.
- 화면: React 19, Vite 8.
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard), SIL Open Font License 1.1.
  소스 브랜치에는 넣지 않고, `pnpm assets` 가 1.3.9 판을 `public/fonts/` 에 받아 두면 빌드할 때 배포본에 함께 실립니다.
- 퀴즈 문항과 자막은 이 저장소에서 새로 작성했습니다.
