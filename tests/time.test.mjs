import test from 'node:test';
import assert from 'node:assert/strict';
import { readTime } from '../lib/time.mjs';

test('times as written on the paper sheet', () => {
  for (const [text, want] of [['905', '09:05'], ['9:05', '09:05'], ['9.05', '09:05'], ['9', '09:00'], ['730', '07:30'], ['1002', '10:02'], ['0850', '08:50'], ['12', '12:00']]) assert.equal(readTime(text, '09:00'), want, text);
  for (const [text, want] of [['503', '17:03'], ['5:30', '17:30'], ['1:35', '13:35'], ['2:40', '14:40'], ['10:00', '22:00'], ['1730', '17:30'], ['11am', '11:00'], ['530p', '17:30'], ['9:05 AM', '09:05'], ['12:00 PM', '12:00'], ['12:15 am', '00:15']]) assert.equal(readTime(text, '18:00'), want, text);
});
test('night shift follows the person\'s own hours', () => { assert.equal(readTime('8:05', '20:00'), '20:05'); assert.equal(readTime('6', '06:00'), '06:00'); });
test('not a time', () => { for (const t of ['', 'x', '975', '25:00', '13pm', '9:5', '12345']) assert.equal(readTime(t, '09:00'), null, t); });
