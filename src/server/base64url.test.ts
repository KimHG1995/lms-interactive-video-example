import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decode, encode } from './base64url.ts';

test('바이트를 주소에 써도 되는 글자로 적고 되돌린다', () => {
  const bytes = new Uint8Array([251, 255, 254, 0, 1, 2, 62, 63]);

  assert.equal(encode(bytes), '-__-AAECPj8');
  assert.deepEqual(decode('-__-AAECPj8'), bytes);
  assert.deepEqual(decode(encode(new Uint8Array(0))), new Uint8Array(0));
});

test('읽을 수 없는 글은 null 로 답한다', () => {
  assert.equal(decode('not base64!'), null);
  assert.equal(decode('abc+/='), null); // 주소용이 아닌 글자
  assert.equal(decode('A'), null); // 있을 수 없는 길이
});
