import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createStrikeLedger } from './lock.ts';

test('꺼 두면 의심이 와도 세지 않고 잠그지 않는다', () => {
  const ledger = createStrikeLedger();

  assert.equal(ledger.strike('scripted'), false);
  assert.equal(ledger.strikes, 0);
  assert.equal(ledger.phase, 'idle');
});

test('정한 횟수에 닿는 의심에서 잠근다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(3);

  assert.equal(ledger.strike('pathless'), false);
  assert.equal(ledger.strike('scripted'), false);
  assert.equal(ledger.locked, false);
  assert.equal(ledger.strike('robotic'), true);
  assert.equal(ledger.locked, true);
  assert.equal(ledger.strikes, 3);
});

test('한 번으로 잠그게 해 두면 첫 의심에서 잠근다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);

  assert.equal(ledger.strike('webdriver'), true);
});

test('사람도 흔히 걸리는 의심은 세지 않는다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);

  assert.equal(ledger.strike('fast-answer'), false);
  assert.equal(ledger.strike('regular-answers'), false);
  assert.equal(ledger.strike('software-gpu'), false);
  assert.equal(ledger.strikes, 0);
});

test('잠긴 동안에 온 의심은 더 세지 않는다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);
  ledger.strike('scripted');

  assert.equal(ledger.strike('scripted'), false);
  assert.equal(ledger.strikes, 1);
});

test('본인 확인을 통과하면 풀리고 처음부터 다시 센다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(2);
  ledger.strike('scripted');
  ledger.strike('scripted');

  assert.equal(ledger.confirm(), true);
  assert.equal(ledger.phase, 'confirming');
  assert.equal(ledger.confirmed(), true);
  assert.equal(ledger.locked, false);
  assert.equal(ledger.strikes, 0);
  assert.equal(ledger.strike('scripted'), false);
  assert.equal(ledger.strike('scripted'), true);
});

test('본인 확인에 실패하면 잠근 채로 두고 다시 확인할 수 있다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);
  ledger.strike('pathless');
  ledger.confirm();

  assert.equal(ledger.rejected(), true);
  assert.equal(ledger.phase, 'locked');
  assert.equal(ledger.confirm(), true);
});

test('확인하는 중에 또 누른 것과, 잠기지 않았을 때의 확인은 받지 않는다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);
  assert.equal(ledger.confirm(), false);

  ledger.strike('pathless');
  ledger.confirm();
  assert.equal(ledger.confirm(), false);
});

test('늦게 온 확인 결과는 무시한다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);
  ledger.strike('pathless');

  assert.equal(ledger.confirmed(), false); // 확인을 시작한 적이 없다
  assert.equal(ledger.rejected(), false);
  assert.equal(ledger.locked, true);
});

test('운영자가 풀어 주면 확인 없이 풀리고 처음부터 다시 센다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);
  assert.equal(ledger.release(), false); // 잠겨 있지 않으면 할 일이 없다

  ledger.strike('scripted');
  ledger.confirm();
  assert.equal(ledger.release(), true);
  assert.equal(ledger.phase, 'idle');
  assert.equal(ledger.strikes, 0);
});

test('횟수를 낮춰도 그 자리에서 잠그지 않고 다음 의심에서 잠근다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(5);
  ledger.strike('scripted');
  ledger.strike('scripted');

  assert.equal(ledger.setLimit(1), false);
  assert.equal(ledger.locked, false);
  assert.equal(ledger.strike('scripted'), true);
});

test('끄면 잠금이 풀리고 세던 것도 지운다', () => {
  const ledger = createStrikeLedger();
  ledger.setLimit(1);
  ledger.strike('scripted');

  assert.equal(ledger.setLimit(0), true); // 잠금이 풀렸다
  assert.equal(ledger.locked, false);
  assert.equal(ledger.strikes, 0);
  assert.equal(ledger.setLimit(0), false);
});
