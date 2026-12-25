import { expect, test } from 'vitest';
import { isHttpUrl } from '../is-http-url';

test.each([
  ['https://example.com/pie', true],
  ['  http://example.com \n', true],
  ['https://example.com/pie\nIngredients\n1 egg', false],
  ['https://example.com my favourite pie', false],
  ['javascript:alert(1)', false],
  ['Apple pie', false],
])('isHttpUrl(%j) is %s', (value, expected) => {
  expect(isHttpUrl(value)).toBe(expected);
});
