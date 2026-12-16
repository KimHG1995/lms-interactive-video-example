// H5P 가 내보내는 xAPI 문장을 화면에 보일 요약과 점수로 바꾼다.
// LMS 라면 같은 문장을 받아 성적으로 저장한다.

import type { Score, XapiStatement } from '../player/types.ts';

export type { Score, XapiStatement };

export type Tone = 'plain' | 'ok' | 'bad' | 'done';

export interface StatementSummary {
  verb: string;
  verbLabel: string;
  name: string;
  /** 다른 문항 안에 든 낱개 질문인지 */
  nested: boolean;
  tone: Tone;
  score?: Score;
  response?: string;
}

export interface ScoreBoard {
  /** 문항의 subContentId → 마지막 점수 */
  items: Readonly<Record<string, Score>>;
  /** 답안을 제출했을 때의 전체 점수 */
  submitted: Score | null;
}

export const EMPTY_BOARD: ScoreBoard = { items: {}, submitted: null };

const VERB_LABELS: Record<string, string> = {
  attempted: '시작',
  interacted: '조작',
  answered: '채점',
  completed: '제출',
  'accessed-copyright': '출처 보기',
};

const verbOf = (statement: XapiStatement) => statement.verb.id.split('/').pop() ?? '';
const subContentIdOf = (statement: XapiStatement) =>
  /subContentId=([0-9a-zA-Z-]+)/.exec(statement.object?.id ?? '')?.[1];
const firstValue = (map?: Record<string, string>) => (map ? Object.values(map)[0] : undefined);
const plainText = (html?: string) => html?.replace(/<[^>]+>/g, '').trim() || undefined;

/** 채점 결과가 실린 문장이면 그 점수 */
function scoreOf(statement: XapiStatement): Score | undefined {
  const verb = verbOf(statement);
  return verb === 'answered' || verb === 'completed' ? statement.result?.score : undefined;
}

// 부모가 영상 전체이면 영상에 직접 놓인 문항이다. 단일 선택 묶음처럼 문항 안에 든
// 낱개 질문도 따로 문장을 내는데, 부모의 id 에 subContentId 가 붙어 있어 구분된다.
function isNested(statement: XapiStatement): boolean {
  const parentId = statement.context?.contextActivities?.parent?.[0]?.id ?? '';
  return parentId.includes('subContentId=');
}

export function describeStatement(statement: XapiStatement): StatementSummary {
  const verb = verbOf(statement);
  const subContentId = subContentIdOf(statement);
  const score = scoreOf(statement);
  const definition = statement.object?.definition;

  let tone: Tone = 'plain';
  if (verb === 'completed' && !subContentId) tone = 'done';
  else if (score) tone = score.raw === score.max ? 'ok' : 'bad';

  const summary: StatementSummary = {
    verb,
    verbLabel: VERB_LABELS[verb] ?? verb,
    name:
      firstValue(definition?.name) ??
      plainText(firstValue(definition?.description)) ??
      (subContentId ? '문항' : '전체'),
    nested: isNested(statement),
    tone,
  };
  if (score) summary.score = score;
  if (statement.result?.response !== undefined) summary.response = statement.result.response;
  return summary;
}

export function addToBoard(board: ScoreBoard, statement: XapiStatement): ScoreBoard {
  const score = scoreOf(statement);
  if (!score) return board;
  const subContentId = subContentIdOf(statement);
  if (!subContentId) {
    return verbOf(statement) === 'completed' ? { ...board, submitted: score } : board;
  }
  // 낱개 질문의 점수는 묶음 점수에 이미 들어 있으므로 합산하지 않는다.
  if (isNested(statement)) return board;
  return { ...board, items: { ...board.items, [subContentId]: score } };
}

export function boardTotal(board: ScoreBoard): Score & { answered: number; submitted: boolean } {
  const scores = Object.values(board.items);
  const sum = (pick: (score: Score) => number) => scores.reduce((total, s) => total + pick(s), 0);
  return {
    raw: board.submitted ? board.submitted.raw : sum((s) => s.raw),
    max: board.submitted ? board.submitted.max : sum((s) => s.max),
    answered: scores.length,
    submitted: board.submitted !== null,
  };
}
