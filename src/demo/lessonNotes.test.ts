import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_POLICY, type PlayerPolicy } from '../player/policy.ts';
import { buildLessonNotes } from './lessonNotes.ts';

const facts = { duration: 66, questionTypes: ['객관식', '참/거짓', '빈칸 채우기'] };
const notes = (patch: Partial<PlayerPolicy> = {}) => buildLessonNotes({ ...DEFAULT_POLICY, ...patch }, facts);

test('구성 요약에 영상 길이와 문제 수, 유형이 들어간다', () => {
  assert.equal(notes().composition, '영상 1:06, 문제 3개(객관식, 참/거짓, 빈칸 채우기)');
});

test('영상 길이를 아직 모르면 문제만 적는다', () => {
  assert.equal(buildLessonNotes(DEFAULT_POLICY, { duration: 0, questionTypes: ['객관식'] }).composition, '문제 1개(객관식)');
});

test('같은 유형이 여러 번 나오면 유형 이름은 한 번만 적는다', () => {
  const composition = buildLessonNotes(DEFAULT_POLICY, { duration: 0, questionTypes: ['객관식', '객관식'] }).composition;

  assert.equal(composition, '문제 2개(객관식)');
});

test('기본 정책이면 제한 꼬리표가 없고, 플레이어가 늘 막는 PIP 만 주의 사항에 남는다', () => {
  assert.deepEqual(notes().badges, []);
  assert.deepEqual(notes().warnings, ['PIP(화면 속 화면) 모드 사용 불가']);
});

test('기본 정책의 필독사항은 풀려 있는 조건을 그대로 알린다', () => {
  assert.deepEqual(notes().must, [
    '탐색 막대로 원하는 위치로 이동 가능(건너뛴 구간은 시청 시간에서 제외)',
    '재생 속도는 최대 2배까지 선택 가능',
    '문제가 나오면 영상이 멈추며, 풀지 않고 넘어갈 수 있음',
    '채점 후 다시 풀기, 해답 보기 가능',
    '마지막 제출 화면에서 답안을 제출해야 점수 확정',
  ]);
});

test('탐색 제한을 필독사항과 꼬리표로 알린다', () => {
  assert.ok(notes({ seek: 'watched' }).must.includes('이미 본 구간까지만 이동 가능(앞으로 건너뛰기 불가)'));
  assert.ok(notes({ seek: 'locked' }).must.includes('탐색 막대, 되감기, 책갈피 사용 불가(처음부터 순서대로 시청)'));
  assert.deepEqual(notes({ seek: 'watched' }).badges, ['건너뛰기 금지']);
  assert.deepEqual(notes({ seek: 'locked' }).badges, ['탐색 잠금']);
});

test('배속 제한을 알린다', () => {
  assert.ok(notes({ maxSpeed: 1 }).must.includes('재생 속도는 1배속 고정'));
  assert.ok(notes({ maxSpeed: 1.5 }).must.includes('재생 속도는 최대 1.5배까지 선택 가능'));
  assert.deepEqual(notes({ maxSpeed: 1 }).badges, ['1배속 고정']);
  assert.deepEqual(notes({ maxSpeed: 1.5 }).badges, ['배속 1.5배까지']);
});

test('문항 관련 제한을 알린다', () => {
  assert.ok(
    notes({ requireAnswer: true }).must.includes('문제가 나오면 풀어야 재생 가능(건너뛰면 문제 위치로 되돌림)'),
  );
  assert.ok(notes({ retry: false }).must.includes('문제는 한 번만 풀 수 있음(다시 풀기 불가), 채점 후 해답 보기 가능'));
  assert.ok(notes({ solutions: false }).must.includes('채점 후 다시 풀기 가능, 해답 보기 미제공'));
  assert.ok(notes({ retry: false, solutions: false }).must.includes('문제는 한 번만 풀 수 있음(다시 풀기, 해답 보기 불가)'));
  assert.deepEqual(notes({ requireAnswer: true, retry: false, solutions: false }).badges, [
    '문제 풀이 필수',
    '다시 풀기 금지',
    '해답 보기 금지',
  ]);
});

test('기기 조작 제한을 주의 사항으로 알린다', () => {
  const strict = notes({ pauseWhenHidden: true, contextMenu: false });

  assert.deepEqual(strict.warnings, [
    'PIP(화면 속 화면) 모드 사용 불가',
    '다른 탭으로 이동하거나 창을 내리면 영상이 멈춤',
    '마우스 오른쪽 버튼 메뉴 사용 불가',
  ]);
  assert.deepEqual(strict.badges, ['탭 이동 시 정지', '우클릭 금지']);
});

test('버튼을 감춘 것도 주의 사항에 적는다', () => {
  assert.deepEqual(notes({ captions: false, fullscreen: false }).warnings, [
    'PIP(화면 속 화면) 모드 사용 불가',
    '자막 버튼 미제공',
    '전체 화면 버튼 미제공',
  ]);
});

test('탐색, 배속, 문제 풀이를 제한하면 우회 조작을 되돌린다고 알린다', () => {
  const reverted = '제한된 조작을 시도하면 막고 기록(우회한 조작은 원래대로 되돌림)';

  assert.ok(notes({ seek: 'watched' }).warnings.includes(reverted));
  assert.ok(notes({ maxSpeed: 1 }).warnings.includes(reverted));
  assert.ok(notes({ requireAnswer: true }).warnings.includes(reverted));
  assert.ok(!notes().warnings.includes(reverted));
});

test('자동 조작 의심 기록을 켜면 꼬리표와 주의 사항으로 알린다', () => {
  const watched = notes({ detectAutomation: true });

  assert.deepEqual(watched.badges, ['자동 조작 감시']);
  assert.deepEqual(watched.warnings, [
    'PIP(화면 속 화면) 모드 사용 불가',
    '자동 조작 프로그램으로 의심되는 입력은 기록',
  ]);
  assert.ok(!notes().warnings.includes('자동 조작 프로그램으로 의심되는 입력은 기록'));
});

test('의심스러운 클릭에 사람 확인을 켜면 기록과 확인을 함께 알린다', () => {
  const challenged = notes({ challengeSuspicious: true });

  assert.deepEqual(challenged.badges, ['자동 조작 감시', '의심 시 사람 확인']);
  assert.deepEqual(challenged.warnings, [
    'PIP(화면 속 화면) 모드 사용 불가',
    '자동 조작 프로그램으로 의심되는 입력은 기록',
    '자동 조작으로 의심되는 클릭이 있으면 영상을 멈추고 사람인지 확인',
  ]);
});

test('의심 기록과 사람 확인을 둘 다 켜도 같은 안내를 두 번 적지 않는다', () => {
  const both = notes({ detectAutomation: true, challengeSuspicious: true });

  assert.deepEqual(both.badges, ['자동 조작 감시', '의심 시 사람 확인']);
  assert.equal(both.warnings.filter((line) => line === '자동 조작 프로그램으로 의심되는 입력은 기록').length, 1);
});

test('의심 누적 잠금을 켜면 몇 번에 잠기는지와 본인 확인을 알린다', () => {
  const locked = notes({ lockAfter: 3 });

  assert.deepEqual(locked.badges, ['자동 조작 감시', '의심 3회 시 잠금']);
  assert.deepEqual(locked.warnings, [
    'PIP(화면 속 화면) 모드 사용 불가',
    '자동 조작 프로그램으로 의심되는 입력은 기록',
    '의심되는 입력이 3회 쌓이면 수강을 잠그고 본인 확인을 요구',
  ]);
});

test('입력을 지켜볼 때는 대리 수강 금지를 필독사항으로 알린다', () => {
  const rule = '본인이 직접 수강해야 하며, AI 에이전트나 매크로 같은 자동 조작 프로그램을 이용한 수강은 금지';

  assert.ok(!notes().must.includes(rule));
  assert.equal(notes({ detectAutomation: true }).must.at(0), rule);
  assert.equal(notes({ lockAfter: 1 }).must.at(0), rule);
});
