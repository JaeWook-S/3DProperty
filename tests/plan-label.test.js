import test from 'node:test';
import assert from 'node:assert/strict';
import { planName } from '../src/walkthrough/plan-label.js';

// 2026-12-14: the 2D plans showed only the first word of a 집들이 piece's title ("화이트 오크 - 사각 러그" -> "화이트").
test('plan labels show the piece name without the set prefix, room prefix or catalog size', () => {
  assert.equal(planName('화이트 오크 - 사각 러그'), '사각 러그');
  assert.equal(planName('다크 스톤 - 세 폭 액자'), '세 폭 액자');
  assert.equal(planName('공용 - 화이트 거울 화장대'), '화이트 거울 화장대');
  assert.equal(planName('소파 279 × 117cm'), '소파');
  assert.equal(planName('안방 킹 침대'), '킹 침대');
  assert.equal(planName('거실 테이블'), '거실 테이블');
});

test('a narrow piece keeps the end of its name (the noun)', () => {
  assert.equal(planName('화이트 오크 - 사각 러그', 3), '러그');
  assert.equal(planName('공용 - 화이트 거울 화장대', 6), '거울 화장대');
  assert.equal(planName('그레이 올리브 - 그레이 평직 러그', 2), '러그');
  assert.equal(planName('다크 스톤 - 화이트 장모 러그', 30), '화이트 장모 러그');
});
