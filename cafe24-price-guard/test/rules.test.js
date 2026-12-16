import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, diff, digitSlip } from '../src/rules.js';

const p = (o) => ({ price: '39000.00', supply_price: '20000.00', retail_price: '45000.00', selling: 'T', display: 'T', product_name: '티셔츠', ...o });
const rules = (prev, cur, s) => evaluate(prev, cur, s).map((a) => a.rule);

test('0을 빠뜨린 가격을 잡는다', () => {
  assert.equal(digitSlip(39000, 3900), -1);
  assert.equal(digitSlip(39000, 390), -2);
  assert.equal(digitSlip(39000, 390000), 1);
  assert.equal(digitSlip(39000, 35000), 0);
  assert.deepEqual(rules(p(), p({ price: '3900.00' })), ['digit_dropped', 'below_cost']);
});

test('큰 폭 인하와 인상', () => {
  assert.deepEqual(rules(p({ supply_price: null }), p({ price: '15000', supply_price: null })), ['big_drop']);
  assert.deepEqual(rules(p(), p({ price: '160000' })), ['big_rise']);
  assert.deepEqual(rules(p(), p({ price: '390000' })), ['digit_added']);
});

test('평범한 할인은 알리지 않는다', () => {
  assert.deepEqual(rules(p(), p({ price: '35000' })), []);
  assert.deepEqual(rules(p(), p({ price: '27300' })), []); // 30% 할인
});

test('0원과 최저 기준', () => {
  assert.deepEqual(rules(p(), p({ price: '0' })), ['zero_price']);
  assert.deepEqual(rules(null, p({ price: '50', supply_price: null })), ['below_min']);
});

test('원가 이하는 처음 보거나 바뀌었을 때만 알린다', () => {
  const low = p({ price: '15000', supply_price: '20000' });
  assert.deepEqual(rules(null, low), ['below_cost']);
  assert.deepEqual(rules(low, low), []);
  assert.deepEqual(rules(low, p({ price: '15000', supply_price: '22000' })), ['below_cost']);
});

test('같은 상태의 0원 알림은 반복하지 않는다', () => {
  const z = p({ price: '0' });
  assert.deepEqual(rules(z, z), []);
});

test('판매 중이 아니면 알리지 않고, 판매를 시작하면 알린다', () => {
  assert.deepEqual(rules(p(), p({ price: '0', selling: 'F' })), []);
  assert.deepEqual(rules(p({ price: '0', selling: 'F' }), p({ price: '0', selling: 'T' })), ['zero_price']);
});

test('설정값을 따른다', () => {
  assert.deepEqual(rules(p(), p({ price: '27300' }), { dropPct: 20 }), ['big_drop']);
  assert.deepEqual(rules(null, p({ price: '15000' }), { checkBelowCost: false }), []);
});

test('변경 이력은 바뀐 항목만 남긴다', () => {
  assert.deepEqual(diff(p(), p({ price: '39000' })), []);
  assert.deepEqual(diff(p(), p({ price: '35000', display: 'F' })), [
    { field: 'price', before: '39000.00', after: '35000' },
    { field: 'display', before: 'T', after: 'F' },
  ]);
  assert.deepEqual(diff(null, p()), []);
});
