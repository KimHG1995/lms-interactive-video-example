import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EMPTY_BOARD, type XapiStatement, addToBoard, boardTotal, describeStatement } from './xapi.ts';

const ACTIVITY = 'http://localhost:4580/h5p/';
const verb = (name: string) => ({ id: `http://adlnet.gov/expapi/verbs/${name}` });

/** 영상에 직접 놓인 문항이 채점되었을 때 나오는 문장 */
function answered(subContentId: string, raw: number, max: number, parentId = ACTIVITY): XapiStatement {
  return {
    verb: verb('answered'),
    object: {
      id: `${ACTIVITY}?subContentId=${subContentId}`,
      definition: { name: { 'en-US': '손질하는 과일' } },
    },
    context: { contextActivities: { parent: [{ id: parentId }] } },
    result: { score: { raw, max }, response: '0' },
  };
}

test('영상에 직접 놓인 문항의 점수를 합산한다', () => {
  let board = addToBoard(EMPTY_BOARD, answered('aaa', 1, 1));
  board = addToBoard(board, answered('bbb', 2, 3));

  assert.deepEqual(boardTotal(board), { raw: 3, max: 4, answered: 2, submitted: false });
});

test('같은 문항을 다시 풀면 마지막 점수만 남긴다', () => {
  let board = addToBoard(EMPTY_BOARD, answered('aaa', 0, 1));
  board = addToBoard(board, answered('aaa', 1, 1));

  assert.deepEqual(boardTotal(board), { raw: 1, max: 1, answered: 1, submitted: false });
});

test('묶음 안의 낱개 질문은 묶음 점수에 이미 들어 있으므로 합산하지 않는다', () => {
  const set = `${ACTIVITY}?subContentId=set`;
  let board = addToBoard(EMPTY_BOARD, answered('child-1', 1, 1, set));
  board = addToBoard(board, answered('child-2', 1, 1, set));
  board = addToBoard(board, answered('set', 2, 2));

  assert.deepEqual(boardTotal(board), { raw: 2, max: 2, answered: 1, submitted: false });
});

test('답안을 제출하면 전체 만점 기준 점수를 쓴다', () => {
  let board = addToBoard(EMPTY_BOARD, answered('aaa', 1, 1));
  board = addToBoard(board, {
    verb: verb('completed'),
    object: { id: ACTIVITY },
    result: { score: { raw: 4, max: 14 } },
  });

  assert.deepEqual(boardTotal(board), { raw: 4, max: 14, answered: 1, submitted: true });
});

test('채점 문장을 기록 한 줄로 요약한다', () => {
  assert.deepEqual(describeStatement(answered('aaa', 0, 1)), {
    verb: 'answered',
    verbLabel: '채점',
    name: '손질하는 과일',
    nested: false,
    tone: 'bad',
    score: { raw: 0, max: 1 },
    response: '0',
  });
});

test('전체 제출 문장은 따로 표시한다', () => {
  const summary = describeStatement({
    verb: verb('completed'),
    object: { id: ACTIVITY },
    result: { score: { raw: 14, max: 14 } },
  });

  assert.equal(summary.tone, 'done');
  assert.equal(summary.verbLabel, '제출');
  assert.equal(summary.name, '전체');
});

test('점수가 없는 문장은 채점으로 치지 않는다', () => {
  const summary = describeStatement({
    verb: verb('interacted'),
    object: { id: `${ACTIVITY}?subContentId=aaa`, definition: { description: { 'en-US': '<p>재료 목록</p>' } } },
  });

  assert.equal(summary.tone, 'plain');
  assert.equal(summary.score, undefined);
  assert.equal(summary.name, '재료 목록');
});
