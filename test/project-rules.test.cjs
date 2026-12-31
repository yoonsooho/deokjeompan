const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const { basename, dirname, join } = require('node:path');
const { test } = require('node:test');

const root = join(__dirname, '..');
// 아직 커밋하지 않은 새 파일도 함께 본다. 한글 이름이 깨지지 않게 -z로 받는다.
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter((file) => file && existsSync(join(root, file)));
const read = (file) => readFileSync(join(root, file), 'utf8');

test('화면과 API 기능 폴더마다 안내(CLAUDE.md)가 있다', () => {
  const features = new Set(files
    .filter((file) => /^apps\/web\/app\/.*page\.tsx$/.test(file) || /^apps\/api\/src\/[^/]+\/.+\.ts$/.test(file))
    .map(dirname));
  assert.ok(features.size > 10, '기능 폴더를 찾지 못했다');

  const missing = [...features].filter((folder) => {
    if (files.includes(`${folder}/CLAUDE.md`)) return false;
    // 글쓰기처럼 작은 화면은 바로 위 폴더의 안내에 `write/`처럼 적어도 된다.
    const parent = `${dirname(folder)}/CLAUDE.md`;
    return !(files.includes(parent) && read(parent).includes(`\`${basename(folder)}/\``));
  });
  assert.deepEqual(missing, [], '이 폴더에 CLAUDE.md를 만들거나, 위 폴더의 CLAUDE.md에 적어 주세요.');
});

test('안내에 적은 파일이 실제로 있다', () => {
  const bases = ['', 'apps/web', 'apps/api', 'apps/api/src'];
  const missing = files.filter((file) => basename(file) === 'CLAUDE.md').flatMap((guide) =>
    [...read(guide).matchAll(/`([\w\-/.[\]]+\.(?:tsx?|mjs|cjs|css|md|ya?ml|sh))`/g)]
      .map(([, name]) => name)
      .filter((name) => ![dirname(guide), ...bases].some((base) => existsSync(join(root, base, name))))
      .map((name) => `${guide}: ${name}`));
  assert.deepEqual(missing, [], '파일을 옮기거나 지웠으면 안내도 고쳐 주세요.');
});
