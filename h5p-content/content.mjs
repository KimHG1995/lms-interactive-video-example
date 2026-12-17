// 퀴즈 콘텐츠 원본. 빌드하면 dist/site/h5p/content/content.json 이 된다.
//
// 영상 흐름 (66초)
//   0:00 재료 소개   0:11 딸기 꼭지 따기   0:15 유리병에 담기 (블루베리, 딸기, 연유, 우유, 쿠키 순)
//   0:32 핸드 블렌더로 갈기   0:45 잔에 따르기   0:51 딸기와 블루베리 올리기   0:57 완성
//
// 인터랙션 좌표 규칙 (Interactive Video)
//   duration       영상 위에 떠 있는 구간 (초)
//   x, y           영상 왼쪽 위 기준 위치 (%)
//   width, height  poster 로 띄울 때의 크기 (em, 영상 가로가 40em)
//   displayType    'button' 은 누르면 대화상자가 열리고, 'poster' 는 영상 위에 바로 펼쳐진다
//   pause          나타날 때 영상을 멈출지
// 인터랙션은 duration.to 가 속한 초가 끝날 때 사라진다 (to: 60 이면 1:01 에 사라짐).
// 같은 자리에 놓은 인터랙션끼리는 구간이 겹치지 않게 1초 이상 띄운다.

export const meta = {
  slug: 'berry-smoothie-quiz',
  title: '베리 스무디 만들기 퀴즈',
  language: 'ko',
  mainLibrary: 'H5P.InteractiveVideo',
  license: 'U',
  licenseExtras: '영상: "Berry Smoothie" by Joanna Siemek, CC BY 3.0, https://vimeo.com/68264542',
  // 영상. from 은 이 폴더 기준 경로, to 는 패키지의 content/ 안에서 쓸 이름
  video: { from: '../vendor/video/berry-smoothie.mp4', to: 'videos/berry-smoothie.mp4' },
  // h5p-content/ 에서 패키지의 content/ 로 그대로 복사할 파일
  contentAssets: [{ from: 'captions.ko.vtt', to: 'videos/captions.ko.vtt' }],
  // 미리보기 화면(src/App.tsx)에 적을 글. 몇 교시 몇 차시인지는 실제 서비스에서 LMS 가 내려 주는 값이다.
  lesson: {
    order: '1교시 1차시',
    credit: {
      text: '영상: “Berry Smoothie” by Joanna Siemek',
      links: [
        { label: 'CC BY 3.0', href: 'https://creativecommons.org/licenses/by/3.0/' },
        { label: 'vimeo.com/68264542', href: 'https://vimeo.com/68264542' },
      ],
    },
  },
};

// 영상 출처 표기. 플레이어 아래 "Rights of use" 버튼에 나온다.
const videoCopyright = {
  license: 'CC BY',
  version: '3.0',
  title: 'Berry Smoothie',
  author: 'Joanna Siemek',
  source: 'https://vimeo.com/68264542',
};

const p = (text) => `<p>${text}</p>`;

export async function createContent(h) {
  const interactions = [
    // ── 정보 팝업 (채점 없음, 영상은 계속 재생)
    {
      duration: { from: 1, to: 9 },
      x: 4,
      y: 8,
      displayType: 'button',
      pause: false,
      label: p('재료 보기'),
      libraryTitle: '텍스트',
      action: await h.sub('H5P.Text', 'ingredients', '재료 목록', {
        text:
          '<p><strong>베리 스무디 재료</strong></p>' +
          '<ul><li>우유 1컵</li><li>블루베리 100g</li><li>딸기 200g</li>' +
          '<li>가당 연유 2큰술</li><li>오트밀 쿠키 4개</li></ul>',
      }),
    },

    // ── 문제 1. 객관식 + 분기
    //    틀리면 "다시 보기" 버튼이 나오고, 누르면 seekTo 시점으로 돌아가 문제를 다시 만난다.
    {
      duration: { from: 12.5, to: 15 },
      x: 6,
      y: 60,
      displayType: 'button',
      pause: true,
      label: p('문제 1'),
      libraryTitle: '객관식',
      adaptivity: {
        correct: { allowOptOut: false, message: '', seekLabel: '' },
        wrong: {
          seekTo: 9,
          allowOptOut: true,
          message: p('과일을 손질하는 장면을 다시 보고 올까요?'),
          seekLabel: '다시 보기',
        },
        requireCompletion: false,
      },
      action: await h.sub('H5P.MultiChoice', 'q1-which-fruit', '손질하는 과일', {
        question: p('지금 꼭지를 따고 있는 과일은 무엇일까요?'),
        answers: [
          {
            text: '<div>딸기</div>',
            correct: true,
            tipsAndFeedback: { chosenFeedback: '<div>맞아요. 딸기는 초록색 꼭지를 따고 씁니다.</div>' },
          },
          {
            text: '<div>블루베리</div>',
            correct: false,
            tipsAndFeedback: { chosenFeedback: '<div>블루베리는 손질 없이 그대로 넣어요.</div>' },
          },
          { text: '<div>라즈베리</div>', correct: false, tipsAndFeedback: {} },
          { text: '<div>체리</div>', correct: false, tipsAndFeedback: {} },
        ],
        behaviour: {
          type: 'single',
          randomAnswers: true,
          enableRetry: true,
          enableSolutionsButton: true,
          passPercentage: 100,
        },
      }),
    },

    // ── 문제 2. 참/거짓, 영상 위에 바로 펼쳐지는 poster 방식
    {
      duration: { from: 29, to: 31.5 },
      x: 30,
      y: 12,
      width: 26,
      height: 14,
      displayType: 'poster',
      buttonOnMobile: true,
      pause: true,
      label: p('문제 2'),
      libraryTitle: '참/거짓',
      visuals: { backgroundColor: 'rgb(255, 255, 255)', boxShadow: true },
      action: await h.sub('H5P.TrueFalse', 'q2-order', '재료 넣는 순서', {
        question: p('오트밀 쿠키는 과일보다 먼저 유리병에 들어갔다.'),
        correct: 'false',
        behaviour: {
          enableRetry: true,
          enableSolutionsButton: true,
          feedbackOnCorrect: '맞아요. 과일이 먼저, 쿠키는 맨 나중에 들어갔습니다.',
          feedbackOnWrong: '과일이 먼저 들어가고 쿠키는 맨 나중이었어요.',
        },
      }),
    },

    // ── 문제 3. 빈칸 채우기: 별표 사이가 정답, 빗금(/)으로 복수 정답
    {
      duration: { from: 35, to: 41 },
      x: 6,
      y: 12,
      displayType: 'button',
      pause: true,
      label: p('문제 3'),
      libraryTitle: '빈칸 채우기',
      action: await h.sub('H5P.Blanks', 'q3-blanks', '스무디 재료 빈칸', {
        text: p('빈칸에 알맞은 재료를 써 넣으세요.'),
        questions: [p('딸기와 *블루베리/블루 베리*를 *우유*, 오트밀 *쿠키/과자*와 함께 갈면 스무디가 됩니다.')],
        behaviour: {
          caseSensitive: false,
          enableRetry: true,
          enableSolutionsButton: true,
          acceptSpellingErrors: false,
        },
      }),
    },

    // ── 문제 4. 단어 끌어다 놓기: 별표 사이가 끌어다 놓을 단어
    {
      duration: { from: 45.5, to: 50 },
      x: 6,
      y: 12,
      displayType: 'button',
      pause: true,
      label: p('문제 4'),
      libraryTitle: '단어 끌어다 놓기',
      action: await h.sub('H5P.DragText', 'q4-order', '재료를 넣은 순서', {
        taskDescription: p('유리병에 재료를 넣은 순서대로 끌어다 놓으세요.'),
        textField: '첫 번째 *블루베리*\n두 번째 *딸기*\n세 번째 *연유*\n네 번째 *우유*\n다섯 번째 *오트밀 쿠키*',
        behaviour: { enableRetry: true, enableSolutionsButton: true, instantFeedback: false },
      }),
    },

    // ── 문제 5. 단일 선택 묶음: 각 문항의 첫 번째 보기가 정답 (화면에서는 섞여 나온다)
    {
      duration: { from: 57.5, to: 60 },
      x: 6,
      y: 12,
      displayType: 'button',
      pause: true,
      label: p('문제 5'),
      libraryTitle: '단일 선택 묶음',
      action: await h.sub('H5P.SingleChoiceSet', 'q5-finish', '갈기와 담아내기', {
        choices: [
          {
            subContentId: 'c0ffee00-0005-4000-8000-000000000001',
            question: p('재료를 가는 데 쓴 도구는?'),
            answers: [p('핸드 블렌더'), p('절구'), p('강판')],
          },
          {
            subContentId: 'c0ffee00-0005-4000-8000-000000000002',
            question: p('완성한 스무디 위에 올린 것은?'),
            answers: [p('딸기와 블루베리'), p('민트 잎'), p('쿠키 조각')],
          },
        ],
        behaviour: {
          autoContinue: true,
          soundEffectsEnabled: false,
          enableRetry: true,
          enableSolutionsButton: true,
          passPercentage: 100,
        },
      }),
    },
    // ── 마무리 요약: 각 묶음의 첫 번째 문장이 정답 (화면에서는 섞여 나온다)
    {
      duration: { from: 62, to: 65 },
      x: 6,
      y: 12,
      displayType: 'button',
      pause: true,
      label: p('마무리 요약'),
      libraryTitle: '요약',
      action: await h.sub('H5P.Summary', 'q6-summary', '마무리 요약', {
        intro: p('알맞은 문장을 고르세요.'),
        summaries: [
          {
            subContentId: 'c0ffee00-0006-4000-8000-000000000001',
            summary: [
              p('이 스무디에는 딸기, 블루베리, 우유, 연유, 오트밀 쿠키가 들어간다.'),
              p('이 스무디에는 라즈베리, 블랙베리, 생크림, 초코 쿠키가 들어간다.'),
              p('이 스무디에는 딸기, 바나나, 요거트, 꿀이 들어간다.'),
            ],
            tip: '',
          },
          {
            subContentId: 'c0ffee00-0006-4000-8000-000000000002',
            summary: [
              p('재료를 유리병에 담아 갈고, 잔에 따라 베리를 올린다.'),
              p('재료를 냄비에 끓여 식힌 뒤 잔에 따른다.'),
              p('재료를 갈아 하룻밤 얼린 뒤 잔에 담는다.'),
            ],
            tip: '',
          },
        ],
      }),
    },
  ];

  // Interactive Video 에는 내장 요약(summary)도 있다. 끝나기 displayAt 초 전에 오른쪽 아래에
  // 버튼만 뜨고 영상은 멈추지 않아 놓치기 쉬워서, 여기서는 위처럼 일반 인터랙션으로 넣고 비워 둔다.
  // 내장 요약을 쓰려면 task 의 params 에 위와 같은 intro, summaries 를 넣으면 된다.
  const summary = {
    displayAt: 3,
    task: await h.sub('H5P.Summary', 'main-summary', '요약', {}),
  };

  return {
    interactiveVideo: {
      video: {
        startScreenOptions: {
          title: meta.title,
          hideStartTitle: false,
          shortStartDescription: '영상 중간에 나오는 버튼을 눌러 문제를 풀어 보세요.',
        },
        // 자막 트랙 (WebVTT). 플레이어의 자막 버튼에서 켠다.
        textTracks: {
          videoTrack: [
            {
              label: '한국어',
              kind: 'subtitles',
              srcLang: 'ko',
              track: { path: 'videos/captions.ko.vtt', mime: 'text/vtt' },
            },
          ],
        },
        files: [{ path: meta.video.to, mime: 'video/mp4', copyright: videoCopyright }],
      },
      assets: {
        interactions,
        // 진행 막대에 표시되는 구간 책갈피
        bookmarks: [
          { time: 0.5, label: '재료 소개' },
          { time: 11, label: '딸기 손질' },
          { time: 15, label: '병에 담기' },
          { time: 32, label: '갈기' },
          { time: 45, label: '잔에 따르기' },
          { time: 57, label: '완성' },
        ],
        // 제출 화면 (문항별 점수와 답안 제출 버튼). 끝에서 1초 안쪽이면 영상이 끝날 때 뜬다.
        endscreens: [{ time: 66, label: '1:06 제출 화면' }],
      },
      summary,
    },
    override: {
      autoplay: false,
      loop: false,
      showBookmarksmenuOnLoad: false,
      showRewind10: true,
      preventSkippingMode: 'none',
      deactivateSound: false,
    },
    ...(await h.l10n('H5P.InteractiveVideo')),
  };
}
