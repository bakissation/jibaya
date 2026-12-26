import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as jibaya from '../src/index.js';
import { FILES, answer } from './vectors/check.mjs';

// The same files as the Rust crate `jibaya`: change them there, then copy them here.
describe.each(FILES)('%s', (file: string) => {
  const url = new URL(`./vectors/${file}.json`, import.meta.url);
  const { cases } = JSON.parse(readFileSync(url, 'utf8')) as { cases: { fn: string; args: object; expect: object }[] };
  it.each(cases.map((vector) => [JSON.stringify([vector.fn, vector.args]), vector] as const))('%s', (_, vector) => {
    expect(answer(jibaya, vector)).toEqual(vector.expect);
  });
});
