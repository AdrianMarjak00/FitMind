import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('farba pri prejdení myšou platí len tam, kde je myš (na mobile by po ťuknutí ostala visieť)', () => {
  const files = readdirSync('src', { recursive: true }).map(String).filter(f => /\.(scss|ts)$/.test(f));
  const loose = files.flatMap(f => {
    const lines = readFileSync(`src/${f}`, 'utf8').split(/\r?\n/);
    return lines.flatMap((line, i) => /:hover\b(?!:)|:hover::/.test(line) && !/^\s*(\/\/|\*)/.test(line) && !/hover: hover/.test(line) && !/hover: hover/.test(lines[i - 1] || '') ? [`${f}:${i + 1} ${line.trim()}`] : []);
  });
  expect(loose).toEqual([]);
});
