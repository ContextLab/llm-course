// Every demo takes its colors from demos/shared/css/demo-styles.css. A demo that defines its own version
// of a shared color, or a course page that writes in the brand green (too dark on a dark background), fails.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const shared = readFileSync('demos/shared/css/demo-styles.css', 'utf8');
const names = new Set([...shared.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]));
for (const name of ['--link', '--green', '--blue', '--orange', '--violet', '--red', '--heat', '--mark']) {
    assert.equal([...shared.matchAll(new RegExp(`^\\s*${name}:`, 'gm'))].length, 2, `${name} needs a dark and a light value`);
}

const files = execFileSync('git', ['ls-files', '*.css', '*.html'], { encoding: 'utf8' }).split('\n')
    .filter((file) => /^(index\.html|(demos|syllabus|assignments)\/)/.test(file) && !/shared\/|vendor|llm-geometry/.test(file));
assert.ok(files.length > 20);
let problems = 0;
for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const own = [...text.matchAll(/(?<![\w(-])(--[\w-]+):/g)].map((match) => match[1]).filter((name) => names.has(name));
    const dark = [...text.matchAll(/(?<![\w-])color:\s*var\(--primary-(color|light|dark)/g)];
    for (const name of new Set(own)) { problems++; console.error(`${file} defines its own ${name}`); }
    if (dark.length) { problems++; console.error(`${file} writes text in the brand green; use var(--link)`); }
}
assert.equal(problems, 0);
console.log(`${files.length} files use the shared colors`);
