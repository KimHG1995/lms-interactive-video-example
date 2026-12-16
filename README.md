# LMS 인터랙티브 비디오 예제

LMS 에 넣을 인터랙티브 비디오 퀴즈의 레퍼런스 예제입니다.
과일(베리 스무디) 영상 위에 한국어 퀴즈를 얹은 H5P Interactive Video 콘텐츠로,
업로드용 `.h5p` 파일과 H5P 서버 없이 정적 서버만으로 도는 미리보기 페이지를 함께 만듭니다.

**데모: <https://kimhg1995.github.io/lms-interactive-video-example/>**

## 빠른 시작

```bash
pnpm install
```

```bash
pnpm fetch
```

```bash
pnpm dev
```

`pnpm dev` 가 빌드한 뒤 <http://127.0.0.1:4580/> 에서 미리보기를 띄웁니다.
Node 22 이상, `zip` 과 `unzip` 명령이 필요합니다 (macOS, Linux 기본 포함).

| 명령 | 하는 일 |
| --- | --- |
| `pnpm fetch` | H5P 라이브러리 묶음과 영상을 `vendor/` 에 내려받음. 이미 있으면 건너뜀 (`--force` 로 다시 받음) |
| `pnpm build` | `dist/site/` 생성 |
| `pnpm serve` | `dist/site/` 를 정적 서버로 띄움. `HOST`, `PORT` 로 덮어쓸 수 있음 |
| `pnpm dev` | `build` 후 `serve` |
| `pnpm pages` | `build` 후 `dist/site/` 를 `gh-pages` 브랜치로 올려 GitHub Pages 에 배포 |

## 산출물

| 경로 | 내용 |
| --- | --- |
| `dist/site/berry-smoothie-quiz.h5p` | LMS (Moodle, WordPress, Lumi 등) 업로드용 패키지. 영상 포함, 약 17 MB |
| `dist/site/h5p/` | 같은 패키지를 풀어 놓은 폴더. 플레이어가 이 폴더를 직접 읽음 |
| `dist/site/h5p/content/content.json` | 최종 콘텐츠 정의. 다른 콘텐츠를 만들 때 참고할 실제 형태 |
| `dist/site/index.html` | 미리보기 페이지 (플레이어, 문항 구성표, xAPI 이벤트 로그) |

`dist/site/` 는 통째로 정적 사이트라 아무 정적 호스팅에나 올릴 수 있습니다.
영상 탐색이 되려면 서버가 HTTP Range 요청을 지원해야 합니다.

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

## 폴더 구조

```text
src/content.mjs      퀴즈 내용. 문항, 시점, 좌표를 여기서 고친다
src/l10n-ko.mjs      버튼, 피드백 같은 화면 문자열 보정
src/captions.ko.vtt  자막
preview/index.html   미리보기 페이지 (h5p-standalone 사용 예)
scripts/fetch-assets.mjs  외부 자산 내려받기
scripts/build.mjs    패키지 조립과 .h5p 압축
scripts/serve.mjs    Range 지원 정적 서버
scripts/deploy-pages.mjs  dist/site 를 gh-pages 브랜치로 배포
vendor/              내려받은 라이브러리와 영상 (git 제외)
dist/                빌드 결과 (git 제외)
```

## 콘텐츠 고치기

`src/content.mjs` 의 `interactions` 배열이 영상 위에 뜨는 문항 목록입니다. 문항 하나의 뼈대는 이렇습니다.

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
`src/l10n-ko.mjs` 로 덮어씁니다.

## 자체 서비스에 붙이기

미리보기 페이지가 최소 연동 예제입니다. 핵심은 이만큼입니다.

```html
<div id="h5p-container"></div>
<script src="./player/main.bundle.js"></script>
<script>
  new H5PStandalone.H5P(document.getElementById('h5p-container'), {
    h5pJsonPath: './h5p', // 풀어 놓은 .h5p 폴더
    frameJs: './player/frame.bundle.js',
    frameCss: './player/styles/h5p.css',
  }).then(() => {
    H5P.externalDispatcher.on('xAPI', (event) => {
      const { verb, object, result } = event.data.statement;
      // 여기서 서버로 보내 성적으로 저장한다
    });
  });
</script>
```

xAPI 문장을 받을 때 알아 둘 점입니다.

- 문항을 채점하면 `answered`, 제출 화면에서 답안을 제출하면 `completed` 가 옵니다.
  `completed` 의 `result.score` 가 전체 점수입니다 (`raw` 와 `max`, 안 푼 문항 포함 만점 기준).
- 문항은 `object.id` 끝의 `?subContentId=...` 로 구분합니다.
- 단일 선택 묶음과 요약은 안에 든 낱개 질문도 따로 `answered` 를 냅니다. 묶음 점수에 이미 들어 있으므로
  합산하면 중복입니다. `context.contextActivities.parent[0].id` 에 `subContentId` 가 있으면 낱개 질문입니다.
- 이어 보기(상태 저장)는 이 예제에 넣지 않았습니다. h5p-standalone 의 `contentUserData`, `saveFreq` 옵션으로 붙입니다.

## 만들면서 확인한 동작

- 인터랙션은 `duration.to` 가 속한 초가 끝날 때 사라집니다 (`to: 60` 이면 1:01 에 사라짐).
  같은 자리에 놓은 문항끼리는 구간을 1초 이상 띄워야 겹치지 않습니다.
- Interactive Video 의 내장 요약(`summary`)은 끝나기 몇 초 전에 버튼만 뜨고 영상을 멈추지 않아 놓치기 쉽습니다.
  그래서 요약도 일반 인터랙션으로 넣고 내장 요약은 비워 두었습니다.
- 제출 화면 시점이 영상 끝에서 1초 안쪽이면 영상이 끝났을 때 뜹니다.
- 자막 경계와 되돌아가기 시점이 정확히 겹치면 앞 자막이 지워지지 않고 남는 경우가 있어, 경계를 조금씩 띄웠습니다.
- 자막 트랙이 있으면 플레이어가 첫 트랙을 기본으로 켭니다.

## 검증 범위

로컬 미리보기(Chromium)에서 모든 문항의 정답과 오답 채점, 오답 분기, 한글 입력, 마우스 끌어다 놓기,
제출 화면, xAPI 문장까지 확인했습니다. 실제 LMS 에 `.h5p` 를 올려 보는 검증은 하지 않았습니다.
패키지에는 편집기 의존 라이브러리까지 넣어, 라이브러리가 설치되지 않은 LMS 에서도 올라가도록 했습니다.

## 출처와 라이선스

- 영상: "Berry Smoothie" by Joanna Siemek, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/),
  <https://vimeo.com/68264542>. h5p.org 의 공식 Interactive Video 예제가 쓰는 영상입니다.
  콘텐츠 메타데이터에 출처를 넣어 플레이어의 "이용 권한" 버튼에 표시됩니다.
- H5P 라이브러리: H5P Hub 공식 배포본 (<https://api.h5p.org/v1/content-types/H5P.InteractiveVideo>).
  패키지에 든 53개 가운데 `library.json` 기준 MIT 32개, GPL3 1개, 퍼블릭 도메인 1개이고
  나머지 19개는 표기가 없습니다. 재배포하기 전에 각 폴더의 라이선스 파일을 확인하세요.
- 플레이어: [h5p-standalone](https://github.com/tunapanda/h5p-standalone) 3.8.2, MIT.
- 퀴즈 문항과 자막은 이 저장소에서 새로 작성했습니다.
