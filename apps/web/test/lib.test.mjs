import assert from 'node:assert/strict';
import test from 'node:test';
import { challengePath, challengeResult, challengeScore } from '../lib/challenge.ts';
import { dailyPick } from '../lib/daily-pick.ts';
import { koreanTime } from '../lib/date.ts';
import { rankTitle } from '../lib/rank-title.ts';
import { internalPath, loginPath, reviewPath } from '../lib/return-path.ts';
import { similarWorks } from '../lib/similar.ts';
import { shorten } from '../lib/site.ts';
import { userPath } from '../lib/user-path.ts';

const work = (slug, genres = [], rest = {}) => ({ slug, genres, hasQuiz: true, count: 0, ...rest });

test('돌아갈 주소는 우리 사이트 안만 받는다', () => {
  for (const path of ['/', '/me', '/add?q=duck', '/anime/frieren#review']) assert.equal(internalPath(path, '/me'), path);
  for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '\\\\evil.com', 'javascript:alert(1)', '/a\nb', '/\t/evil.com', '/.//evil.com', '/..//evil.com', '/a/..//evil.com', '/%2e//evil.com', '', null, undefined, ['/me'], `/${'a'.repeat(500)}`]) {
    assert.equal(internalPath(bad, '/me'), '/me', String(bad));
  }
  assert.equal(loginPath('/add?q=오리'), `/login?next=${encodeURIComponent('/add?q=오리')}`);
  assert.equal(reviewPath('frieren', 3), '/anime/frieren/episodes/3#review');
});

test('도전 링크의 점수는 0부터 5까지만 받고, 친구와 견준다', () => {
  assert.deepEqual(['0', '4', '5'].map((value) => challengeScore(value)), [0, 4, 5]);
  for (const bad of ['6', '-1', '4.5', '04', '<b>', '', undefined, ['4', '5']]) assert.equal(challengeScore(bad), null, String(bad));
  assert.equal(challengePath('frieren', 4), '/anime/frieren/quiz?score=4');
  assert.match(challengeResult(5, 3), /2개 차이로 이겼어요/);
  assert.match(challengeResult(2, 3), /친구가 1개 더/);
  assert.match(challengeResult(3, 3), /비겼어요/);
});

test('시간은 서버 시간대와 상관없이 한국 시간으로 보여준다', () => {
  assert.match(koreanTime('2026-12-31T15:30:00Z'), /^2027\. 1\. 1\..*(00|24):30$/);
});

test('오늘의 작품은 한국 자정에 바뀌고, 퀴즈가 있는 작품이 빠짐없이 돌아온다', () => {
  const works = [...'abcdefg'].map((slug) => work(slug));
  const list = [...works, work('no-quiz', [], { hasQuiz: false })];
  const at = (time) => dailyPick(list, Date.parse(time)).slug;
  assert.equal(at('2026-12-30T15:00:00Z'), at('2026-12-31T14:59:59Z'));
  assert.notEqual(at('2026-12-31T14:59:59Z'), at('2026-12-31T15:00:00Z'));
  assert.equal(dailyPick([...list].reverse(), 0).slug, dailyPick(list, 0).slug, '목록 순서와 상관없다');
  for (let size = 1; size <= works.length; size++) {
    const picks = Array.from({ length: size }, (_, day) => dailyPick(works.slice(0, size), day * 86_400_000).slug);
    assert.equal(new Set(picks).size, size);
  }
  assert.equal(dailyPick([]), undefined);
});

test('비슷한 작품은 장르가 많이 겹치는 순서다', () => {
  const works = [work('me', ['액션', '모험']), work('one', ['액션']), work('two', ['액션', '모험']), work('wide', ['액션', '모험', '일상']), work('none', ['일상'])];
  assert.deepEqual(similarWorks(works[0], works).map(({ slug }) => slug), ['two', 'wide', 'one']);
  assert.equal(similarWorks(works[0], Array.from({ length: 9 }, (_, i) => work(`w${i}`, ['액션']))).length, 6);
});

test('덕력 칭호와 주소, 줄거리 줄이기', () => {
  assert.deepEqual([0, 79, 80, 1200, 99999].map(rankTitle), ['새싹 덕후', '새싹 덕후', '골드 수집가', '전설의 덕왕', '전설의 덕왕']);
  assert.equal(userPath('덕/후 ?'), `/users/${encodeURIComponent('덕/후 ?')}`);
  assert.equal(shorten('가\n\n 나'), '가 나');
  assert.equal(shorten('가'.repeat(200)).length, 150);
});
