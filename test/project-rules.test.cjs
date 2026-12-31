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

const sources = (pattern) => files.filter((file) => pattern.test(file)).map((file) => ({ file, code: read(file) }));

test('공용 타입 폴더에는 타입만 있다', () => {
  // 상수나 함수를 내보내면 빌드는 되어도 실행할 때 깨진다.
  const values = read('packages/contracts/index.ts').split('\n').filter((line) => /^export (?!type |interface )/.test(line));
  assert.deepEqual(values, []);
});

test('브라우저에서 도는 코드는 API와 로그인 정보를 직접 다루지 않는다', () => {
  const clients = sources(/^apps\/web\/(app|components)\/.*\.tsx?$/).filter(({ code }) => /^['"]use client['"]/.test(code));
  assert.ok(clients.length > 5);
  const wrong = clients.filter(({ code }) => /\bfetch\(|from '[^']*lib\/(api|session)'|next\/headers/.test(code)).map(({ file }) => file);
  assert.deepEqual(wrong, [], '서버 화면이나 actions.ts에서 부르세요.');
});

test('날짜는 lib/date.ts로만 보여준다', () => {
  // 서버 시간대는 한국이 아니라서, 다른 방법으로 쓰면 날짜가 어긋난다.
  const wrong = sources(/^apps\/web\/(app|components|lib)\/.*\.tsx?$/)
    .filter(({ file, code }) => file !== 'apps/web/lib/date.ts' && /\.toLocale\w*String\(|Intl\.DateTimeFormat|\.get(Hours|Date|Month|FullYear)\(/.test(code)).map(({ file }) => file);
  assert.deepEqual(wrong, []);
});

test('키와 비밀번호가 저장소에 없고, 배포에 액세스 키를 쓰지 않는다', () => {
  const secret = /AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{40}/;
  const text = files.filter((file) => !/\.(png|jpe?g|webp|ico|woff2?|ttf)$/.test(file));
  assert.deepEqual(text.filter((file) => secret.test(read(file))), []);
  assert.deepEqual(files.filter((file) => /(^|\/)\.env(\.|$)/.test(file) && !/\.(example|development)$/.test(file)), []);
  assert.deepEqual(sources(/^\.github\/workflows\//).filter(({ code }) => /aws-secret-access-key|AWS_SECRET_ACCESS_KEY/.test(code)).map(({ file }) => file), []);
});

test('서버 이미지는 설치 스크립트를 돌리지 않는다', () => {
  // 돌리면 better-sqlite3를 직접 빌드하려다, 도구가 없는 이미지에서 실패한다. 이미지는 머지한 뒤에야 만들어져서 PR 검사로는 알 수 없다.
  assert.match(read('Dockerfile'), /^RUN npm ci .*--ignore-scripts/m);
});

test('최강자 월드컵의 후보가 웹과 API에서 같다', () => {
  // 다르면 새 후보를 뽑은 선택이 저장되지 않는다.
  const web = [...read('apps/web/lib/worldcup.ts').matchAll(/^ {2}\{ id: '([\w-]+)', name:/gm)].map(([, id]) => id);
  const api = read('apps/api/src/worldcups/strongest.ts').split('strongestCandidates = [')[1].match(/'[\w-]+'/g).map((id) => id.slice(1, -1));
  assert.equal(web.length, 16);
  assert.deepEqual(api, web);
});

test('확인창과 화면 위에 뜨는 창은 공통 부품으로 만든다', () => {
  const own = files.filter((file) => /^apps\/web\/(app|components|lib)\/.*\.tsx?$/.test(file) && file !== 'apps/web/components/modal.tsx'
    && /<dialog|\b(window\.)?(confirm|alert|prompt)\(/.test(read(file)));
  assert.deepEqual(own, [], '브라우저 기본 창 대신 components/confirm.tsx의 ask와 tell이나 components/modal.tsx를 써 주세요.');
});
