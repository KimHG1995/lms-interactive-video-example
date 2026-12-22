import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createTypingTracker } from './typing.ts';

type Tracker = ReturnType<typeof createTypingTracker>;

/** 키를 하나 눌러 글자 하나가 들어온 input 이벤트 */
const typed = (data: string, value: string) => ({
  trusted: true,
  inputType: 'insertText',
  data,
  composing: false,
  value,
});

/** 한글 자판으로 조합하는 중에 나는 input 이벤트 */
const composed = (data: string, value: string) => ({
  trusted: true,
  inputType: 'insertCompositionText',
  data,
  composing: true,
  value,
});

/** 사람이 영문을 한 글자씩 친다. 마지막에 빈칸에 든 글을 돌려준다. */
function typeOut(tracker: Tracker, field: object, text: string, start = ''): string {
  let value = start;
  for (const letter of text) {
    value += letter;
    assert.equal(tracker.input(field, typed(letter, value)), null);
  }
  return value;
}

/** 키를 눌렀다 바로 뗀다. */
function tap(tracker: Tracker, key: string, at: number) {
  const finding = tracker.keyDown({ key, repeat: false }, at);
  tracker.keyUp(key);
  return finding;
}

// ── 제출 때 대조: 빈칸의 글이 입력 이벤트로 설명되는가

test('사람이 한 글자씩 친 글은 맞춰 봐도 의심하지 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  const value = typeOut(tracker, field, 'apple');
  assert.equal(tracker.settle(field, value), null);
});

test('스크립트가 값을 직접 넣으면 맞춰 볼 때 알린다', () => {
  const tracker = createTypingTracker();
  const field = {};
  assert.deepEqual(tracker.settle(field, '수박'), { kind: 'silent-text', value: 2 });
});

test('한 글자만 치고 나머지를 직접 넣어도 알린다', () => {
  const tracker = createTypingTracker();
  const field = {};
  typeOut(tracker, field, 'a');
  assert.deepEqual(tracker.settle(field, 'apple'), { kind: 'silent-text', value: 5 });
});

test('한 번 알린 직접 대입은 같은 값으로 다시 알리지 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  assert.equal(tracker.settle(field, '수박')?.kind, 'silent-text');
  assert.equal(tracker.settle(field, '수박'), null);
});

test('문항이 앞뒤 공백을 떼어 다시 쓴 것은 의심하지 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  typeOut(tracker, field, ' apple ');
  // H5P 의 빈칸 채우기는 채점할 때 &nbsp; 를 공백으로 바꾸고 앞뒤 공백을 뗀 값을 빈칸에 다시 쓴다.
  assert.equal(tracker.settle(field, 'apple'), null);
  const other = {};
  tracker.seen(other, 'a&nbsp;');
  assert.equal(tracker.settle(other, 'a'), null);
});

test('다시 풀기로 비워진 것은 의심하지 않고, 그 뒤에 또 직접 넣으면 다시 알린다', () => {
  const tracker = createTypingTracker();
  const field = {};
  assert.equal(tracker.settle(field, '수박')?.kind, 'silent-text');
  assert.equal(tracker.settle(field, ''), null);
  assert.deepEqual(tracker.settle(field, '참외'), { kind: 'silent-text', value: 2 });
});

test('처음 보일 때 들어 있던 글은 기준으로 삼는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  tracker.seen(field, '사과');
  assert.equal(tracker.settle(field, '사과'), null);
  // 이미 아는 빈칸은 다시 보여도 기준을 바꾸지 않는다.
  tracker.seen(field, '수박');
  assert.equal(tracker.settle(field, '수박')?.kind, 'silent-text');
});

test('빈칸마다 따로 맞춰 본다', () => {
  const tracker = createTypingTracker();
  const first = {};
  const second = {};
  const value = typeOut(tracker, first, 'apple');
  assert.equal(tracker.settle(first, value), null);
  assert.deepEqual(tracker.settle(second, 'apple'), { kind: 'silent-text', value: 5 });
});

// ── 입력 순간의 모양

test('한글 자판으로 조합해 친 글은 의심하지 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  assert.equal(tracker.input(field, composed('ㅅ', 'ㅅ')), null);
  assert.equal(tracker.input(field, composed('수', '수')), null);
  assert.equal(tracker.input(field, composed('ㅂ', '수ㅂ')), null);
  assert.equal(tracker.input(field, composed('바', '수바')), null);
  assert.equal(tracker.input(field, composed('박', '수박')), null);
  assert.equal(tracker.settle(field, '수박'), null);
});

test('스크립트가 만든 input 이벤트로 채우면 알리고, 맞춰 볼 때 또 알리지는 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  const sample = { trusted: false, inputType: '', data: '', composing: false, value: '수박' };
  assert.deepEqual(tracker.input(field, sample), { kind: 'scripted-text', value: 2 });
  assert.equal(tracker.settle(field, '수박'), null);
});

test('스크립트가 만든 input 이벤트라도 빈칸이 비어 있으면 알리지 않는다', () => {
  const tracker = createTypingTracker();
  const sample = { trusted: false, inputType: '', data: '', composing: false, value: '' };
  assert.equal(tracker.input({}, sample), null);
});

test('키를 누르지 않고 여러 글자가 한 번에 들어오면 알린다', () => {
  const tracker = createTypingTracker();
  assert.deepEqual(tracker.input({}, typed('수박', '수박')), { kind: 'inserted-text', value: 2 });
  assert.deepEqual(tracker.input({}, typed('watermelon', 'watermelon')), { kind: 'inserted-text', value: 10 });
});

test('조합 없이 들어온 한글 한 글자를 알리되, 같은 빈칸에서는 한 번만 알린다', () => {
  const tracker = createTypingTracker();
  const field = {};
  assert.deepEqual(tracker.input(field, typed('수', '수')), { kind: 'uncomposed-hangul', value: 1 });
  assert.equal(tracker.input(field, typed('박', '수박')), null);
  // 다른 빈칸은 따로 센다.
  assert.equal(tracker.input({}, typed('ㅅ', 'ㅅ'))?.kind, 'uncomposed-hangul');
});

test('붙여넣기와 끌어다 놓기는 참고로 알린다', () => {
  const tracker = createTypingTracker();
  const pasted = { trusted: true, inputType: 'insertFromPaste', data: '수박', composing: false, value: '수박' };
  assert.deepEqual(tracker.input({}, pasted), { kind: 'pasted-text', value: 2 });
  const dropped = { trusted: true, inputType: 'insertFromDrop', data: 'apple', composing: false, value: 'apple' };
  assert.deepEqual(tracker.input({}, dropped), { kind: 'pasted-text', value: 5 });
});

test('붙여 넣은 글을 이벤트가 알려 주지 않으면 늘어난 글자 수를 적는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  typeOut(tracker, field, 'ab');
  const pasted = { trusted: true, inputType: 'insertFromPaste', data: '', composing: false, value: 'ab수박' };
  assert.deepEqual(tracker.input(field, pasted), { kind: 'pasted-text', value: 2 });
});

test('기호나 그림 글자가 한 번에 들어온 것은 의심하지 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  // 공백을 두 번 치면 마침표로 바꿔 주는 설정, 그림 글자 고르기 창
  assert.equal(tracker.input(field, typed('. ', 'a. ')), null);
  assert.equal(tracker.input(field, typed('👨‍👩‍👧', 'a. 👨‍👩‍👧')), null);
});

test('지우기와 글 고침은 의심하지 않는다', () => {
  const tracker = createTypingTracker();
  const field = {};
  typeOut(tracker, field, 'aple');
  const erased = { trusted: true, inputType: 'deleteContentBackward', data: '', composing: false, value: 'apl' };
  assert.equal(tracker.input(field, erased), null);
  const fixed = { trusted: true, inputType: 'insertReplacementText', data: 'apple', composing: false, value: 'apple' };
  assert.equal(tracker.input(field, fixed), null);
  assert.equal(tracker.settle(field, 'apple'), null);
});

test('손으로 누르는 자판이 없는 기기에서는 한 번에 들어온 글과 조합 없는 한글을 의심하지 않는다', () => {
  // 휴대폰 자판은 낱말을 통째로 넣고(자동 완성, 밀어 쓰기, 음성), 한글을 조합 이벤트 없이 넣기도 한다.
  const tracker = createTypingTracker({ physicalKeyboard: false });
  const field = {};
  assert.equal(tracker.input(field, typed('수박', '수박')), null);
  assert.equal(tracker.input(field, typed('은', '수박은')), null);
  // 이벤트 없이 바뀐 글과 스크립트가 만든 이벤트는 기기와 상관없이 알린다.
  assert.equal(tracker.settle(field, '참외')?.kind, 'silent-text');
  const scripted = { trusted: false, inputType: '', data: '', composing: false, value: '사과' };
  assert.equal(tracker.input({}, scripted)?.kind, 'scripted-text');
});

// ── 키 간격

test('사람의 타자 간격은 의심하지 않는다', () => {
  const tracker = createTypingTracker();
  let at = 0;
  for (const [index, gap] of [140, 95, 180, 110, 230, 88, 150, 121, 97, 164].entries()) {
    at += gap;
    assert.equal(tap(tracker, `Key${index}`, at), null);
  }
});

test('뗀 뒤에 누르기를 사람보다 빠르게 네 번 이으면 알린다', () => {
  const tracker = createTypingTracker();
  assert.equal(tap(tracker, 'KeyW', 1000), null);
  assert.equal(tap(tracker, 'KeyA', 1012), null);
  assert.equal(tap(tracker, 'KeyT', 1020), null);
  assert.deepEqual(tap(tracker, 'KeyE', 1032), { kind: 'fast-keys', value: 12 });
});

test('이어지는 빠른 타자는 한 번만 알리고, 쉬었다가 다시 이으면 또 알린다', () => {
  const tracker = createTypingTracker();
  const findings = [];
  for (let index = 0; index < 10; index += 1) findings.push(tap(tracker, 'KeyA', 1000 + index * 5));
  assert.deepEqual(
    findings.filter((finding) => finding !== null),
    [{ kind: 'fast-keys', value: 5 }],
  );
  const again = [];
  for (let index = 0; index < 4; index += 1) again.push(tap(tracker, 'KeyB', 3000 + index * 2));
  assert.deepEqual(again, [null, null, null, { kind: 'fast-keys', value: 2 }]);
});

test('키를 겹쳐 누르는 빠른 타자는 의심하지 않는다', () => {
  // 사람이 빨리 칠 때는 앞의 키를 떼기 전에 다음 키를 누른다. 손바닥으로 여러 키를 한꺼번에 눌러도 그렇다.
  const tracker = createTypingTracker();
  assert.equal(tracker.keyDown({ key: 'KeyT', repeat: false }, 1000), null);
  assert.equal(tracker.keyDown({ key: 'KeyH', repeat: false }, 1015), null);
  assert.equal(tracker.keyDown({ key: 'KeyE', repeat: false }, 1030), null);
  assert.equal(tracker.keyDown({ key: 'KeyN', repeat: false }, 1045), null);
  assert.equal(tracker.keyDown({ key: 'KeyM', repeat: false }, 1060), null);
});

test('누르고 있어서 되풀이되는 키는 세지 않는다', () => {
  const tracker = createTypingTracker();
  assert.equal(tracker.keyDown({ key: 'Backspace', repeat: false }, 1000), null);
  for (let index = 1; index <= 20; index += 1) {
    assert.equal(tracker.keyDown({ key: 'Backspace', repeat: true }, 1000 + index * 20), null);
  }
});

test('Shift 같은 보조 키는 세지 않는다', () => {
  const tracker = createTypingTracker();
  assert.equal(tap(tracker, 'KeyA', 1000), null);
  assert.equal(tap(tracker, 'KeyB', 1005), null);
  assert.equal(tracker.keyDown({ key: 'ShiftLeft', repeat: false }, 1007), null);
  assert.equal(tap(tracker, 'KeyC', 1010), null);
  // Shift 를 누른 채여도 글자 키끼리는 겹치지 않았다.
  assert.deepEqual(tap(tracker, 'KeyD', 1015), { kind: 'fast-keys', value: 5 });
});

test('Meta 를 떼면 눌려 있던 키를 잊는다', () => {
  // macOS 는 Command 를 누른 동안 다른 키의 keyup 을 주지 않는다. 잊지 않으면 그 뒤로 모든 타자가 겹친 것으로 보인다.
  const tracker = createTypingTracker();
  tracker.keyDown({ key: 'MetaLeft', repeat: false }, 100);
  tracker.keyDown({ key: 'KeyV', repeat: false }, 180);
  tracker.keyUp('MetaLeft');
  assert.equal(tap(tracker, 'KeyW', 1000), null);
  assert.equal(tap(tracker, 'KeyA', 1004), null);
  assert.equal(tap(tracker, 'KeyT', 1008), null);
  assert.equal(tap(tracker, 'KeyE', 1012)?.kind, 'fast-keys');
});

test('창을 떠났다 오면 눌려 있던 키를 잊는다', () => {
  const tracker = createTypingTracker();
  tracker.keyDown({ key: 'KeyV', repeat: false }, 100);
  tracker.release();
  assert.equal(tap(tracker, 'KeyW', 1000), null);
  assert.equal(tap(tracker, 'KeyA', 1004), null);
  assert.equal(tap(tracker, 'KeyT', 1008), null);
  assert.equal(tap(tracker, 'KeyE', 1012)?.kind, 'fast-keys');
});

test('간격이 거의 같은 타자를 여섯 번 이으면 참고로 알린다', () => {
  const tracker = createTypingTracker();
  const times = [1000, 1102, 1206, 1309, 1411, 1515];
  const findings = times.map((at, index) => tap(tracker, `Key${index}`, at));
  assert.deepEqual(findings.slice(0, 5), [null, null, null, null, null]);
  assert.deepEqual(findings[5], { kind: 'regular-keys', value: 2 });
  // 같은 흐름이 이어지는 동안에는 다시 알리지 않는다.
  assert.equal(tap(tracker, 'KeyX', 1618), null);
});

test('간격이 들쭉날쭉하다가 고르게 이어지면 고른 구간만 본다', () => {
  const tracker = createTypingTracker();
  let at = 0;
  const findings = [];
  for (const gap of [300, 140, 210, 100, 101, 99, 100, 102]) {
    at += gap;
    findings.push(tap(tracker, 'KeyA', at));
  }
  assert.deepEqual(findings.slice(0, 7), [null, null, null, null, null, null, null]);
  assert.deepEqual(findings[7], { kind: 'regular-keys', value: 3 });
});

test('오래 쉰 뒤의 키는 앞의 흐름과 잇지 않는다', () => {
  const tracker = createTypingTracker();
  let at = 0;
  for (const gap of [100, 100, 100, 5000, 100, 100]) {
    at += gap;
    assert.equal(tap(tracker, 'KeyA', at), null);
  }
});

test('손으로 누르는 자판이 없는 기기에서는 키 간격을 보지 않는다', () => {
  const tracker = createTypingTracker({ physicalKeyboard: false });
  for (let index = 0; index < 8; index += 1) assert.equal(tap(tracker, 'KeyA', 1000 + index * 3), null);
});
