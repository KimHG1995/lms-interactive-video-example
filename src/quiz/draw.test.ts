import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type PoolVariant, type QuestionPool, applyDraw, drawQuiz, newSeed, parseSeed, seededRandom } from './draw.ts';

const variant = (id: string, library: string, from: number): PoolVariant => ({
  duration: { from, to: from + 3 },
  action: { library: `${library} 1.0`, subContentId: id },
});

/** 네 구간, 구간마다 유형이 다른 문제 네 개 */
const POOL: QuestionPool = {
  slots: ['a', 'b', 'c', 'd'].map((slot, index) => ({
    id: slot,
    variants: ['H5P.MultiChoice', 'H5P.TrueFalse', 'H5P.Blanks', 'H5P.DragText'].map((library) =>
      variant(`${slot}-${library}`, library, 10 + index * 30),
    ),
  })),
};
const ids = (drawn: PoolVariant[]) => drawn.map((item) => item.action.subContentId);
const typesOf = (drawn: PoolVariant[]) => drawn.map((item) => item.action.library.split(' ')[0]);

test('구간마다 한 문제씩, 구간 순서대로 뽑는다', () => {
  const drawn = drawQuiz(POOL, seededRandom(7));

  assert.equal(drawn.length, 4);
  assert.deepEqual(
    ids(drawn).map((id) => id[0]),
    ['a', 'b', 'c', 'd'],
  );
});

test('같은 번호로 뽑으면 같은 구성이 나온다', () => {
  assert.deepEqual(ids(drawQuiz(POOL, seededRandom(1234))), ids(drawQuiz(POOL, seededRandom(1234))));
});

test('번호가 다르면 구성이 달라지고, 모든 문제가 골고루 나온다', () => {
  const seen = new Set<string>();
  const combos = new Set<string>();
  for (let seed = 1; seed <= 300; seed += 1) {
    const drawn = ids(drawQuiz(POOL, seededRandom(seed)));
    drawn.forEach((id) => seen.add(id));
    combos.add(drawn.join(','));
  }

  assert.equal(seen.size, 16);
  assert.ok(combos.size >= 20, `구성 ${combos.size}가지`);
});

test('유형이 넉넉하면 한 번에 같은 유형이 겹치지 않는다', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const types = typesOf(drawQuiz(POOL, seededRandom(seed)));
    assert.equal(new Set(types).size, 4, `seed ${seed}: ${types.join(', ')}`);
  }
});

test('유형이 모자라면 가장 덜 나온 유형부터 쓴다', () => {
  const pool: QuestionPool = {
    slots: ['a', 'b', 'c', 'd'].map((slot, index) => ({
      id: slot,
      variants: ['H5P.MultiChoice', 'H5P.TrueFalse'].map((library) => variant(`${slot}-${library}`, library, index * 10)),
    })),
  };

  for (let seed = 1; seed <= 100; seed += 1) {
    const types = typesOf(drawQuiz(pool, seededRandom(seed)));
    assert.equal(types.filter((type) => type === 'H5P.MultiChoice').length, 2, `seed ${seed}: ${types.join(', ')}`);
  }
});

test('문제가 하나뿐인 구간은 늘 그 문제가 나오고, 다른 구간이 그 유형을 피한다', () => {
  const pool: QuestionPool = {
    slots: [
      { id: 'a', variants: [variant('a-1', 'H5P.MultiChoice', 5), variant('a-2', 'H5P.TrueFalse', 5)] },
      { id: 'b', variants: [variant('b-only', 'H5P.MultiChoice', 20)] },
    ],
  };

  for (let seed = 1; seed <= 50; seed += 1) {
    assert.deepEqual(ids(drawQuiz(pool, seededRandom(seed))), ['a-2', 'b-only']);
  }
});

test('빈 문제 은행에서는 아무것도 뽑지 않는다', () => {
  assert.deepEqual(drawQuiz({ slots: [] }, seededRandom(1)), []);
  assert.deepEqual(drawQuiz({ slots: [{ id: 'a', variants: [] }] }, seededRandom(1)), []);
});

test('뽑은 문제로 콘텐츠의 문제 은행 문항을 바꿔 끼운다', () => {
  const info = variant('info', 'H5P.Text', 1);
  const content = {
    interactiveVideo: {
      video: { files: ['v.mp4'] },
      assets: { interactions: [info, POOL.slots[0]!.variants[0]!, POOL.slots[1]!.variants[0]!], bookmarks: [{ time: 1 }] },
    },
    override: { autoplay: false },
  };
  const drawn = [POOL.slots[1]!.variants[2]!, POOL.slots[0]!.variants[1]!];

  const next = applyDraw(content, POOL, drawn);

  // 은행에 없는 안내 팝업은 그대로, 은행 문항은 뽑힌 것으로, 나오는 시각 순서로
  assert.deepEqual(ids(next.interactiveVideo.assets.interactions), ['info', 'a-H5P.TrueFalse', 'b-H5P.Blanks']);
  assert.deepEqual(next.interactiveVideo.assets.bookmarks, [{ time: 1 }]);
  assert.deepEqual(next.override, { autoplay: false });
  // 원본은 건드리지 않는다
  assert.equal(content.interactiveVideo.assets.interactions.length, 3);
  assert.deepEqual(ids(content.interactiveVideo.assets.interactions), ['info', 'a-H5P.MultiChoice', 'b-H5P.MultiChoice']);
});

test('주소의 출제 번호를 읽는다', () => {
  assert.equal(parseSeed('?seed=482913'), 482913);
  assert.equal(parseSeed('?seek=locked&seed=7'), 7);
  assert.equal(parseSeed(''), null);
  assert.equal(parseSeed('?seed='), null);
  assert.equal(parseSeed('?seed=abc'), null);
  assert.equal(parseSeed('?seed=-3'), null);
  assert.equal(parseSeed('?seed=1.5'), null);
});

test('새 출제 번호는 여섯 자리 수다', () => {
  for (const value of [0, 0.000001, 0.5, 0.999999]) {
    const seed = newSeed(() => value);
    assert.ok(Number.isInteger(seed) && seed >= 100000 && seed <= 999999, String(seed));
  }
});
