// 문항 대화상자 손질. 정책(PlayerPolicy)과 무관하게 늘 적용한다.
//   1. 문항이 대화상자보다 길어 안쪽이 스크롤될 때도 "정답 확인" 단추 줄은 늘 아래에 보이게 한다.
//      휴대폰에서는 대화상자가 영상 크기를 넘지 못해, 단추가 스크롤해야 나오는 곳으로 밀린다.
//   2. 화면 크기가 바뀌어도(기기를 돌림, 창 크기 조절, 전체 화면 나가기) 열어 둔 문항을 닫지 않는다.
//      Interactive Video 는 좁은 화면용 배치와 넓은 화면용 배치를 오갈 때, 그리고 전체 화면을 나갈 때
//      대화상자를 닫는다. 문항을 열 때 재생 중이었다면 닫으면서 영상까지 다시 튼다.
// Interactive Video 1.27, H5P.DragNBar 1.5 의 내부 이름에 기대고 있다.
import { clickInternally } from './suspicionWatch.ts';
import type { H5PInteraction, InteractiveVideoInstance } from './types.ts';

export const QUESTION_DIALOG_CSS = `
/*
 * 문항 틀은 overflow: hidden 이라 스스로 스크롤 영역이 되어, 그 안의 단추 줄이 대화상자의 스크롤을 따라 붙지 못한다.
 * 스크롤 영역을 만들지 않는 clip 으로 바꾼다. clip 을 모르는 브라우저(Safari 15 이하)는 visible 을 쓴다.
 * flow-root 는 hidden 이 해 주던 대로 안쪽 여백과 띄운 요소를 틀 안에 가둔다.
 */
.h5p-interactive-video .h5p-dialog .h5p-dialog-interaction.h5p-question {
  display: flow-root; overflow: visible; overflow: clip;
}
/*
 * 단추 줄. 채점 뒤에는 점수 막대 옆에 놓이려고 inline-block 에 좁은 너비가 되는데, 그러면 붙었을 때
 * 흰 바탕이 줄의 일부만 가린다. 대화상자에서는 늘 한 줄을 다 쓰게 한다.
 * 단추는 띄운 요소(float)라서 block 이면 줄 높이가 0 이 된다. flow-root 로 단추를 줄 안에 담는다.
 */
.h5p-dialog .h5p-question > .h5p-question-buttons.h5p-question-visible {
  position: sticky; bottom: 0; z-index: 3;
  display: flow-root; width: auto; margin: 0; padding: 0.6em 1em 0.7em;
  background: #fff; box-shadow: 0 -0.5em 0.5em -0.5em rgba(0, 0, 0, 0.3);
}
`;

/** 화면 크기가 바뀌어도 열어 둔 문항을 유지한다. 돌려주는 함수는 원래대로 되돌린다. */
export function keepQuestionOpen(instance: InteractiveVideoInstance): () => void {
  const dialog = instance.dnb?.dialog;
  const resizeMobileView = instance.resizeMobileView;
  const trigger = instance.trigger;
  if (!dialog || !resizeMobileView || !trigger) return () => {};
  let detached = false;

  const element = (interaction: H5PInteraction) => interaction.getElement()?.get(0);
  /** 대화상자로 열려 있는 문항 */
  const openedInDialog = () =>
    dialog.isOpen()
      ? instance.interactions?.find((interaction) => element(interaction)?.getAttribute('aria-expanded') === 'true')
      : undefined;
  /** 넓은 화면에서 영상 위에 펼쳐져 있는 문항 (displayType 이 poster). 좁은 화면에서는 단추로 접힌다. */
  const spreadOnVideo = () =>
    instance.isMobileView
      ? undefined
      : instance.interactions?.find(
          (interaction) => interaction.isVisible() && interaction.isAnswerable() && !interaction.isButton(),
        );

  /**
   * H5P 는 꼭 풀어야 하는 문항(adaptivity.requireCompletion)이 떠 있으면 대화상자를 닫지 않는다.
   * run 이 도는 동안만 그렇다고 답해서 그 길을 타게 한다.
   */
  let keepDepth = 0;
  function keeping<T>(run: () => T): T {
    // 겹쳐 불려도(전체 화면을 나오는 도중에 크기가 바뀌는 등) 바깥쪽이 끝날 때까지 유지한다.
    if (keepDepth === 0) instance.hasUncompletedRequiredInteractions = () => true;
    keepDepth += 1;
    try {
      return run();
    } finally {
      keepDepth -= 1;
      // 인스턴스에 얹은 것을 지우면 원래 메서드(prototype)가 다시 보인다.
      if (keepDepth === 0) delete instance.hasUncompletedRequiredInteractions;
    }
  }

  // ── 좁은 화면용 배치와 넓은 화면용 배치를 오갈 때
  instance.resizeMobileView = () => {
    const wasMobile = instance.isMobileView;
    const question = openedInDialog() ?? spreadOnVideo();
    if (!question) return resizeMobileView.call(instance);

    keeping(() => resizeMobileView.call(instance));
    if (instance.isMobileView === wasMobile) return;

    // 대화상자의 위치와 크기는 열 때 정해지므로, 바뀐 배치에 맞게 H5P 가 다시 열게 한다.
    // 문항 인스턴스는 그대로라서 고른 답과 채점 결과가 남는다.
    instance.restoreTabIndexes?.();
    const button = question.isButton() ? element(question) : undefined;
    if (button) clickInternally(button);
    // 넓은 화면에서 영상 위에 펼쳐지는 문항은 내용이 그쪽으로 옮겨 갔다. 빈 대화상자만 닫는다.
    else if (dialog.isOpen()) dialog.close(true);
  };

  // ── 전체 화면에서 나올 때
  instance.trigger = (event: unknown, ...rest: unknown[]) => {
    const keep = event === 'exitFullScreen' && Boolean(openedInDialog());
    return keep ? keeping(() => trigger.call(instance, event, ...rest)) : trigger.call(instance, event, ...rest);
  };

  // ── 좁은 화면에서는 대화상자가 영상 크기에 맞춰지는데, 안쪽 높이 한도는 열 때 한 번만 잰다.
  // 화면이 줄면 내용이 대화상자 밖으로 잘려 나가므로 크기가 바뀔 때마다 다시 재게 한다.
  // H5P 의 off() 는 iframe 밖에서 만든 함수를 받지 못하므로(instanceof Function) 떼는 대신 끈다.
  instance.on?.('resize', () => {
    if (!detached && instance.isMobileView && dialog.isOpen()) dialog.resize();
  });

  return () => {
    detached = true;
    delete instance.resizeMobileView;
    delete instance.trigger;
  };
}
