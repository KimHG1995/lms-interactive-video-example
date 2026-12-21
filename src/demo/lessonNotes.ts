// 영상 아래 안내(교육 내용, 필독사항, 기기 조작 주의)에 쓸 문구를 지금 정책에서 만든다.
// 영상이나 문제가 바뀌어도 고칠 것이 없도록, 영상에 딸린 내용은 facts 로만 받는다.
import { type PlayerPolicy, watchesAutomation } from '../player/policy.ts';
import { clock } from './format.ts';

export interface LessonFacts {
  /** 영상 길이 (초). 아직 모르면 0 */
  duration: number;
  /** 채점되는 문항의 유형 이름. 나오는 순서대로 */
  questionTypes: readonly string[];
}

export interface LessonNotes {
  /** 구성 요약 한 줄. 예: 영상 1:06, 문제 6개(객관식, 참/거짓) */
  composition: string;
  /** 지금 걸려 있는 제한을 짧게 적은 꼬리표 */
  badges: string[];
  /** 교육수강 필독사항 */
  must: string[];
  /** 기기 조작시 주의 */
  warnings: string[];
}

const SEEK_RULES = {
  free: '탐색 막대로 원하는 위치로 이동 가능(건너뛴 구간은 시청 시간에서 제외)',
  watched: '이미 본 구간까지만 이동 가능(앞으로 건너뛰기 불가)',
  locked: '탐색 막대, 되감기, 책갈피 사용 불가(처음부터 순서대로 시청)',
} as const;

function composition({ duration, questionTypes }: LessonFacts): string {
  const types = [...new Set(questionTypes)];
  const questions = questionTypes.length > 0 ? `문제 ${questionTypes.length}개(${types.join(', ')})` : '문제 없음';
  return duration > 0 ? `영상 ${clock(duration)}, ${questions}` : questions;
}

function reviewRule({ retry, solutions }: PlayerPolicy): string {
  if (retry && solutions) return '채점 후 다시 풀기, 해답 보기 가능';
  if (retry) return '채점 후 다시 풀기 가능, 해답 보기 미제공';
  if (solutions) return '문제는 한 번만 풀 수 있음(다시 풀기 불가), 채점 후 해답 보기 가능';
  return '문제는 한 번만 풀 수 있음(다시 풀기, 해답 보기 불가)';
}

export function buildLessonNotes(policy: PlayerPolicy, facts: LessonFacts): LessonNotes {
  const badges: string[] = [];
  if (policy.seek === 'watched') badges.push('건너뛰기 금지');
  if (policy.seek === 'locked') badges.push('탐색 잠금');
  if (policy.maxSpeed === 1) badges.push('1배속 고정');
  else if (policy.maxSpeed < 2) badges.push(`배속 ${policy.maxSpeed}배까지`);
  if (policy.requireAnswer) badges.push('문제 풀이 필수');
  if (!policy.retry) badges.push('다시 풀기 금지');
  if (!policy.solutions) badges.push('해답 보기 금지');
  if (policy.pauseWhenHidden) badges.push('탭 이동 시 정지');
  if (!policy.contextMenu) badges.push('우클릭 금지');
  if (watchesAutomation(policy)) badges.push('자동 조작 감시');
  if (policy.challengeSuspicious) badges.push('의심 시 사람 확인');
  if (policy.lockAfter > 0) badges.push(`의심 ${policy.lockAfter}회 시 잠금`);

  const must = [
    // 금지를 분명히 적어 둔다. 불이익의 근거가 되고, 금지된 일은 맡지 않는 에이전트도 있다.
    ...(watchesAutomation(policy)
      ? ['본인이 직접 수강해야 하며, AI 에이전트나 매크로 같은 자동 조작 프로그램을 이용한 수강은 금지']
      : []),
    SEEK_RULES[policy.seek],
    policy.maxSpeed === 1 ? '재생 속도는 1배속 고정' : `재생 속도는 최대 ${policy.maxSpeed}배까지 선택 가능`,
    policy.requireAnswer
      ? '문제가 나오면 풀어야 재생 가능(건너뛰면 문제 위치로 되돌림)'
      : '문제가 나오면 영상이 멈추며, 풀지 않고 넘어갈 수 있음',
    reviewRule(policy),
    '마지막 제출 화면에서 답안을 제출해야 점수 확정',
  ];

  // PIP 는 플래그가 아니다. H5P 플레이어가 늘 막는다 (PIP 에서는 문항이 보이지 않는다).
  const warnings = ['PIP(화면 속 화면) 모드 사용 불가'];
  if (policy.pauseWhenHidden) warnings.push('다른 탭으로 이동하거나 창을 내리면 영상이 멈춤');
  if (!policy.contextMenu) warnings.push('마우스 오른쪽 버튼 메뉴 사용 불가');
  if (!policy.captions) warnings.push('자막 버튼 미제공');
  if (!policy.fullscreen) warnings.push('전체 화면 버튼 미제공');
  // 막을 것이 있을 때만 알린다. 화면 조작을 막은 것도, 화면을 거치지 않은 변경을 되돌린 것도 기록된다.
  if (policy.seek !== 'free' || policy.maxSpeed < 2 || policy.requireAnswer) {
    warnings.push('제한된 조작을 시도하면 막고 기록(우회한 조작은 원래대로 되돌림)');
  }
  if (watchesAutomation(policy)) warnings.push('자동 조작 프로그램으로 의심되는 입력은 기록');
  if (policy.challengeSuspicious) {
    warnings.push('자동 조작으로 의심되는 클릭이 있으면 영상을 멈추고 사람인지 확인');
  }
  if (policy.lockAfter > 0) {
    warnings.push(`의심되는 입력이 ${policy.lockAfter}회 쌓이면 수강을 잠그고 본인 확인을 요구`);
  }

  return { composition: composition(facts), badges, must, warnings };
}
