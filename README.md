# LMS 인터랙티브 비디오 예제

LMS 에 넣을 인터랙티브 비디오 퀴즈의 레퍼런스 예제입니다.
과일(베리 스무디) 영상 위에 한국어 퀴즈를 얹은 H5P Interactive Video 콘텐츠와,
그것을 React 에서 띄우고 탐색, 배속, 문항 풀이, 자막, 전체 화면을 플래그로 제어하는 플레이어 컴포넌트가 들어 있습니다.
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
| `pnpm assets` | H5P 라이브러리 묶음과 영상을 `vendor/` 에 내려받음. 이미 있으면 건너뜀 (`--force` 로 다시 받음) |
| `pnpm h5p` | `h5p-content/` 로 H5P 패키지를 만들어 `public/` 에 둠 |
| `pnpm dev` | `h5p` 후 Vite 개발 서버 |
| `pnpm build` | `h5p`, 타입 검사 후 `dist/site/` 에 정적 사이트 생성 |
| `pnpm preview` | `dist/site/` 를 띄워 확인 |
| `pnpm test` | 제어 로직 단위 테스트 (`node --test`) |
| `pnpm pages` | `build` 후 `dist/site/` 를 `gh-pages` 브랜치로 올려 GitHub Pages 에 배포 |
| `pnpm artifact` | 재생에 필요한 파일만 추린 묶음을 `dist/artifact/` 에 만듦 (아래 "다른 곳에 올리기") |

## 산출물

| 경로 | 내용 |
| --- | --- |
| `public/berry-smoothie-quiz.h5p` | LMS (Moodle, WordPress, Lumi 등) 업로드용 패키지. 영상 포함, 약 17 MB |
| `public/h5p/` | 같은 패키지를 풀어 놓은 폴더. 플레이어가 이 폴더를 직접 읽음 |
| `public/h5p/content/content.json` | 최종 콘텐츠 정의. 다른 콘텐츠를 만들 때 참고할 실제 형태 |
| `public/player/` | h5p-standalone 이 iframe 안에 싣는 H5P 코어 |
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
  questionDialog.ts           문항 대화상자 손질 (단추 줄 고정, 화면이 바뀌어도 유지)
  fullscreenFallback.ts       전체 화면 보완
src/demo/                 미리보기 화면 (수강 화면 모양의 안내, 제어 패널, 문항 구성표, 점수, xAPI 기록)
  lessonNotes.ts              안내 카드 문구를 정책에서 만드는 곳 (순수 로직)
  useLessonContent.ts         content.json 에서 제목, 소개, 문항 목록 읽기
src/App.tsx               미리보기 화면 조립
h5p-content/content.mjs   퀴즈 내용. 문항, 시점, 좌표를 여기서 고친다
h5p-content/l10n-ko.mjs   버튼, 피드백 같은 화면 문자열 보정
h5p-content/captions.ko.vtt  자막
scripts/fetch-assets.mjs  외부 자산 내려받기
scripts/build-h5p.mjs     패키지 조립과 .h5p 압축
scripts/deploy-pages.mjs  dist/site 를 gh-pages 브랜치로 배포
scripts/stage-artifact.mjs  재생에 필요한 파일만 추려 dist/artifact 에 담기
vendor/                   내려받은 라이브러리와 영상 (git 제외)
public/                   build-h5p 가 만든 것 (git 제외)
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
/>;
```

`ref` 로 `jumpTo(초)` 를 부를 수 있습니다. 정책이 허용하지 않는 이동이면 `false` 를 돌려줍니다.
H5P 는 영상이 화면 밖으로 완전히 나가면 재생을 멈추므로, 영상을 화면에 들인 뒤에 불러야 합니다.

화면에 맞춰 모양을 바꾸는 옵션도 있습니다.

- `frame={false}` 는 플레이어 아래에 H5P 가 붙이는 막대(이용 권한 버튼)를 없앱니다.
- `frameCss="..."` 는 iframe 안에 CSS 를 넣습니다. 미리보기 화면은 `src/demo/playerTheme.ts` 로
  조작 막대와 버튼 색, 글꼴을 바깥 화면에 맞춥니다. Interactive Video 1.27 의 클래스 이름에 기대므로
  라이브러리 버전을 올리면 다시 확인해야 합니다.

미리보기 화면의 글꼴은 Pretendard 입니다. `public/fonts/pretendard/PretendardVariable.woff2` 가 있으면 쓰고,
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
| 영상 파일 | `vendor/video/` 의 mp4. 이름을 바꾸면 `scripts/build-h5p.mjs` 의 `VIDEO` 와 `content.mjs` 의 `files[].path` 도 함께 |
| 문항, 시점, 책갈피, 제출 화면 시점 | `h5p-content/content.mjs` |
| 제목, 시작 화면 소개 | `content.mjs` 의 `meta.title`, `startScreenOptions.shortStartDescription` |
| 자막 | `h5p-content/captions.ko.vtt` |
| 영상 출처 표기 | `content.mjs` 의 `videoCopyright`, `meta.licenseExtras`, `src/App.tsx` 의 `Credits` |
| 교시, 차시 표기 | `src/App.tsx` 의 `LESSON_ORDER` |

미리보기 화면의 제목 막대, "교육 내용" 카드(제목, 소개, 영상 길이, 문제 수와 유형), 문항 구성표는
`content.json` 에서 읽으므로 따로 고칠 것이 없습니다. 필독사항과 조작 주의 문구는 영상이 아니라 정책을 따릅니다.

## 만들면서 확인한 동작

- 인터랙션은 `duration.to` 가 속한 초가 끝날 때 사라집니다 (`to: 60` 이면 1:01 에 사라짐).
  같은 자리에 놓은 문항끼리는 구간을 1초 이상 띄워야 겹치지 않습니다.
- Interactive Video 의 내장 요약(`summary`)은 끝나기 몇 초 전에 버튼만 뜨고 영상을 멈추지 않아 놓치기 쉽습니다.
  그래서 요약도 일반 인터랙션으로 넣고 내장 요약은 비워 두었습니다.
- 제출 화면 시점이 영상 끝에서 1초 안쪽이면 영상이 끝났을 때 뜹니다.
- 제출 화면은 문항을 하나라도 풀었을 때만 저절로 뜹니다. 하나도 안 풀었으면 조작 막대의 별 버튼으로 엽니다.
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

- 단위 테스트 54개: 정책 읽고 쓰기, 탐색 감시, 문제 풀이 확인, 시청 구간 집계, 안내 문구 생성, xAPI 점수 집계.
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
- "다른 탭으로 가면 멈춤" 은 `visibilitychange` 를 흉내 내서 확인했습니다. 실제 탭 전환으로는 확인하지 못했습니다.
- React 로 옮기기 전에 모든 문항의 정답과 오답 채점, 한글 입력, 마우스 끌어다 놓기를 확인했고,
  콘텐츠(`content.json`)는 그때와 같습니다. 옮긴 뒤에는 객관식과 제출만 다시 풀어 보았습니다.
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
  소스 브랜치에는 넣지 않고, `public/fonts/` 에 둔 채로 빌드하면 배포본에 함께 실립니다.
- 퀴즈 문항과 자막은 이 저장소에서 새로 작성했습니다.
