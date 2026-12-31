import assert from 'node:assert/strict';
import test from 'node:test';
import { challengePath, challengeResult, challengeScore } from '../lib/challenge.ts';
import { dailyPick } from '../lib/daily-pick.ts';
import { koreanTime } from '../lib/date.ts';
import { rankTitle } from '../lib/rank-title.ts';
import { internalPath, loginPath, reviewPath } from '../lib/return-path.ts';
import { fitsIn, fromOurSite } from '../lib/request.ts';
import { similarWorks } from '../lib/similar.ts';
import { shorten } from '../lib/site.ts';
import { userPath } from '../lib/user-path.ts';
import { byeNote, choose, cupSize, currentMatch, fighters, firstLetter, josa, matchLabel, photoPath, pickedFighter, shuffle, startCup, userCupPath } from '../lib/worldcup.ts';
import { draftProblem, emptySlots, fitSize, readDraft, resizeSlots, saveQuestion, startDraft, writeDraft } from '../lib/worldcup-draft.ts';
import { photoPlaces, startTierDraft, tierProblem, validTierSize } from '../lib/tier-draft.ts';
import { defaultTiers, itemLabel, maxTiers, place, placedCount, readTierLink, readTiers, tierLink } from '../lib/tier.ts';

const work = (slug, genres = [], rest = {}) => ({ slug, genres, hasQuiz: true, count: 0, ...rest });
import { backPath } from '../lib/back-path.ts';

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

test('월드컵은 서로 다른 작품의 16명이 15번 겨루고, 진 후보는 다시 나오지 않는다', () => {
  assert.equal(fighters.length, 16);
  for (const key of ['id', 'name', 'slug']) assert.equal(new Set(fighters.map((fighter) => fighter[key])).size, 16, key);
  const entries = shuffle(fighters);
  assert.deepEqual(new Set(entries), new Set(fighters));
  let cup = startCup(entries);
  const labels = [];
  const lost = new Set();
  while (currentMatch(cup)) {
    const match = currentMatch(cup);
    assert.ok(match.every((fighter) => fighter && !lost.has(fighter.id)));
    labels.push(matchLabel(cup));
    const side = labels.length % 2;
    lost.add(match[1 - side].id);
    cup = choose(cup, side);
  }
  assert.equal(labels.length, 15);
  assert.equal(lost.size, 15);
  assert.deepEqual([labels[0], labels[7], labels[8], labels[12], labels[14]], ['16강 1/8', '16강 8/8', '8강 1/4', '4강 1/2', '결승']);
  assert.ok(!lost.has(cup.round[0].id));
  assert.equal(choose(cup, 0), cup);
});

test('후보가 몇 개든 짝이 안 맞는 판에 하나만 부전승이고, 모두 나와서 한 번씩만 진다', () => {
  assert.deepEqual([3, 4, 5, 8, 9, 13, 16, 17, 33, 65, 128].map(cupSize), [4, 4, 8, 8, 16, 16, 16, 32, 64, 128, 128]);
  for (let count = 3; count <= 128; count++) {
    let cup = startCup(Array.from({ length: count }, (_, index) => index));
    const [seen, lost, labels, rested] = [new Set(), new Set(), [], []];
    while (currentMatch(cup)) {
      const match = currentMatch(cup);
      if (!cup.winners.length) {
        assert.equal(cup.bye === null, byeNote(cup) === '');
        if (cup.bye !== null) rested.push(cup.bye);
        labels.push(matchLabel(cup).split(' ')[0]);
      }
      assert.ok(match.every((entry) => entry !== undefined && !lost.has(entry) && entry !== cup.bye));
      match.forEach((entry) => seen.add(entry));
      lost.add(match[Math.random() < 0.5 ? 0 : 1]);
      cup = choose(cup, lost.has(match[0]) ? 1 : 0);
    }
    assert.deepEqual([seen.size, lost.size], [count, count - 1], `후보 ${count}개`);
    assert.equal(new Set(rested).size, rested.length, '같은 후보가 두 번 쉬지 않는다');
    const expected = [128, 64, 32, 16, 8, 4].filter((size) => size <= cupSize(count)).map((size) => `${size}강`);
    assert.deepEqual(labels, [...expected, '결승'], `후보 ${count}개`);
  }
  const cup = startCup(Array.from({ length: 13 }, (_, index) => index));
  assert.deepEqual([matchLabel(cup), byeNote(cup)], ['16강 1/6', '후보 하나는 부전승이라 8강에서 나와요.']);
  assert.equal(byeNote(startCup([1, 2, 3])), '후보 하나는 부전승이라 결승에서 나와요.');
});

test('월드컵을 저장하기 전에 부전승, 작아지는 강, 빼는 후보를 물어본다', () => {
  const slots = (count, size) => resizeSlots(draftOf(count).slots, size, () => ({ name: '', photoId: null }));
  assert.equal(saveQuestion(slots(16, 16), null), null);
  assert.equal(saveQuestion(slots(13, 16), null).title, '부전승을 넣어 만들까요?');
  assert.match(saveQuestion(slots(7, 16), null).body, /16강 대신 8강이 돼요\. 짝이 안 맞는/);
  assert.deepEqual(saveQuestion(slots(8, 16), null), { title: '8강으로 만들까요?', body: '후보가 8개라 16강 대신 8강이 돼요. 부전승은 없어요.' });
  // 고칠 때: 오타만 고치거나 순서를 바꾸면 묻지 않고, 어떤 길로든 원래 후보가 빠지면 표가 사라진다고 알린다.
  const saved = (count) => slots(count, count).map((slot, index) => ({ ...slot, id: `c${index}` }));
  const ids = (count) => saved(count).map(({ id }) => id);
  const padded = (list, size) => resizeSlots(list, size, () => ({ name: '', photoId: null }));
  assert.equal(saveQuestion(padded(saved(13), 16), ids(13)), null);
  assert.equal(saveQuestion(saved(8).reverse(), ids(8)), null);
  assert.equal(saveQuestion(padded([...saved(5), { name: '새후보', photoId: null }], 8), ids(5)).title, '부전승을 넣어 바꿀까요?');
  const blank = saved(16).with(2, { id: 'c2', name: ' ', photoId: null });
  const replaced = padded([{ name: '', photoId: null }, ...saved(5).slice(1), { name: '새후보', photoId: null }], 8);
  for (const [list, before] of [[blank, 16], [replaced, 5], [saved(8).slice(0, 4), 8], [saved(8).with(0, { name: '새후보', photoId: null }), 8]]) {
    const { title, body } = saveQuestion(list, ids(before));
    assert.match(title, /^후보 \d개를 뺄까요\?$/);
    assert.match(body, /^뺀 후보가 받은 표는 사라지고 되돌릴 수 없어요\./);
  }
  assert.equal(saveQuestion(blank, ids(16)).body.split('\n\n').length, 2);
});

test('월드컵 링크는 정해 둔 이름표만 받고, 이름에 맞는 조사를 붙인다', () => {
  assert.equal(pickedFighter('saitama').name, '사이타마');
  for (const bad of ['', '사이타마', '<b>', '__proto__', undefined, ['saitama', 'luffy']]) assert.equal(pickedFighter(bad), null);
  assert.equal(josa('사이타마', '이', '가'), '사이타마가');
  assert.equal(josa('메구밍', '을', '를'), '메구밍을');
});

const draftOf = (count = 8, rest = {}) => ({ title: '든든한 선배', spoiler: false, slots: emptySlots(count).map((slot, index) => ({ ...slot, name: `후보${index + 1}` })), ...rest });
const renamed = (at, name) => ({ ...draftOf(), slots: draftOf().slots.map((slot, index) => index === at ? { ...slot, name } : slot) });

test('월드컵 주제는 2~40자, 이름은 1~20자이고 빈칸을 빼고 세며 겹칠 수 없다', () => {
  for (const draft of [draftOf(), draftOf(16), draftOf(8, { title: '선배' }), draftOf(8, { title: ` ${'가'.repeat(40)} ` }), renamed(0, ` ${'가'.repeat(20)} `)]) assert.equal(draftProblem(draft), null);
  for (const title of ['', ' 가 ', '가'.repeat(41)]) assert.equal(draftProblem(draftOf(8, { title })).at, 'title', title);
  assert.equal(draftProblem(renamed(3, '가'.repeat(21))).at, 3);
  // 빈 칸은 빼고 만들 수 있지만, 후보는 3개부터이고 사진만 있는 칸에는 이름을 적어야 한다.
  for (const name of ['', '   ']) assert.equal(draftProblem(renamed(3, name)), null);
  const first = (count) => ({ ...draftOf(), slots: resizeSlots(draftOf(count).slots, 8, () => ({ name: '', photoId: null })) });
  assert.equal(draftProblem(first(3)), null);
  assert.deepEqual(draftProblem(first(2)), { at: 2, message: '후보를 3개 이상 적어 주세요.' });
  const photo = first(4);
  photo.slots[6].photoId = 'p';
  assert.deepEqual(draftProblem(photo), { at: 6, message: '7번 이름을 적어 주세요.' });
  // 뒤에 적은 쪽을 고치게 한다. 자모를 나눠 적은 같은 이름도 겹친 것이다.
  assert.deepEqual(draftProblem(renamed(5, ' 후보2 ')), { at: 5, message: '2번과 이름이 같아요. 다르게 적어 주세요.' });
  assert.equal(draftProblem(renamed(5, '후보2'.normalize('NFD'))).at, 5);
});

test('월드컵 인원을 늘리면 빈 칸이 생기고, 줄이면 앞 칸만 남는다', () => {
  const empty = () => ({ name: '', photoId: null });
  const wide = resizeSlots(draftOf().slots, 16, empty);
  assert.deepEqual([wide.length, wide[7].name, wide[8].name], [16, '후보8', '']);
  assert.deepEqual(resizeSlots(draftOf(16).slots, 8, empty), draftOf().slots);
});

test('적던 월드컵은 그대로 되살리고, 망가졌거나 원래 글이 바뀌었으면 버린다', () => {
  const draft = draftOf(8, { spoiler: true });
  draft.slots[0] = { id: 'a', name: '프리렌', photoId: 'p1' };
  assert.deepEqual(readDraft(writeDraft(draft, 'base'), 'base'), draft);
  assert.equal(readDraft(writeDraft(draft, 'base'), 'other'), null);
  for (const bad of [null, '', '{', 'null', '[]', '{"base":"base"}', JSON.stringify({ base: 'base', title: '주제', spoiler: false, slots: [] })]) assert.equal(readDraft(bad, 'base'), null, String(bad));
  // 올리다 만 사진은 번호가 없으니 기억하지 않는다.
  draft.slots[1].upload = { file: {}, error: '' };
  assert.equal('upload' in readDraft(writeDraft(draft, ''), '').slots[1], false);
  assert.deepEqual(startDraft(null), { title: '', spoiler: false, slots: emptySlots(8) });
});

test('사진은 비율을 지키며 긴 쪽을 800px 이하로 줄이고, 작은 사진은 키우지 않는다', () => {
  assert.deepEqual(fitSize(4000, 3000), { width: 800, height: 600 });
  assert.deepEqual(fitSize(1000, 4000), { width: 200, height: 800 });
  assert.deepEqual(fitSize(300, 200), { width: 300, height: 200 });
  assert.deepEqual(fitSize(10000, 1), { width: 800, height: 1 });
});

test('회원 월드컵의 링크와 사진 주소, 이름 첫 글자', () => {
  assert.equal(userCupPath('a1'), '/worldcups/a1');
  assert.equal(userCupPath('a1', 'b&c'), '/worldcups/a1?pick=b%26c');
  assert.equal(photoPath(null), null);
  assert.equal(photoPath('https://s4.anilist.co/a.png'), 'https://s4.anilist.co/a.png');
  assert.equal(photoPath('../x'), '/worldcup-photos/..%2Fx');
  assert.deepEqual(['프리렌', ' 봇치', '😀오리', ' '].map(firstLetter), ['프', '봇', '😀', '?']);
});

test('사진과 백업 주소는 우리 화면에서 보낸, 크기를 밝힌 요청만 받는다', () => {
  const request = (headers) => ({ headers: new Headers(headers) });
  assert.equal(fromOurSite(request({ origin: 'https://duck.example', host: 'duck.example' })), true);
  assert.equal(fromOurSite(request({ origin: 'https://duck.example', host: '127.0.0.1:3100', 'x-forwarded-host': 'duck.example' })), true);
  for (const origin of ['https://evil.example', 'null', 'duck.example', undefined]) assert.equal(fromOurSite(request({ ...(origin && { origin }), host: 'duck.example' })), false, String(origin));
  assert.equal(fitsIn(request({ 'content-length': '10' }), 10), true);
  for (const size of ['11', 'x', undefined]) assert.equal(fitsIn(request({ ...(size && { 'content-length': size }) }), 10), false, String(size));
});

test('티어표는 후보를 한 줄에만 두고, 링크로 보내면 그대로 읽힌다', () => {
  const ids = Array.from({ length: 128 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
  let tiers = place(place(defaultTiers(), ids[0], 0), ids[1], 0);
  tiers = place(tiers, ids[0], 2);
  assert.deepEqual(tiers.map(({ items }) => items), [[ids[1]], [], [ids[0]], [], []]);
  assert.equal(placedCount(place(tiers, ids[0], null)), 1);
  const read = (link, known = ids) => {
    const query = new URL(link, 'http://x').searchParams;
    const rows = query.getAll('row');
    return readTierLink({ tier: query.get('tier') ?? undefined, row: rows.length > 1 ? rows : rows[0] }, known);
  };

  assert.equal(tierLink('a', defaultTiers()), '/tiers/a');
  assert.equal(new URL(tierLink('strongest', tiers), 'http://x').searchParams.has('row'), false);
  assert.deepEqual(read(tierLink('a', tiers)), tiers);

  // 줄을 바꾸고 128개를 모두 넣어도 그대로 읽히고, 메신저에서 잘리지 않을 길이다.
  const custom = Array.from({ length: maxTiers }, (_, index) => ({ name: `인생 & 최고 ${index}`, color: index, items: ids.filter((_, at) => at % maxTiers === index) }));
  assert.deepEqual(read(tierLink('a', custom)), custom);
  assert.ok(tierLink('a', custom).length < 2000);

  // 그사이 없어진 후보는 빼고, 남은 것이 없으면 빈 티어표로 연다.
  assert.deepEqual(read(tierLink('a', tiers), ids.slice(1))[2].items, []);
  assert.equal(read(tierLink('a', tiers), ids.slice(5)), null);
  const code = new URL(tierLink('a', tiers), 'http://x').searchParams.get('tier').slice(0, 5);
  assert.equal(placedCount(readTierLink({ tier: `${code}${code}.${code}...` }, ids)), 1);
});

test('잘못된 티어표 링크와 기억은 버린다', () => {
  const code = new URL(tierLink('a', place(defaultTiers(), 'x', 0)), 'http://x').searchParams.get('tier').slice(0, 5);
  assert.ok(readTierLink({ tier: `${code}....` }, ['x']));
  for (const query of [{}, { tier: '' }, { tier: ['a', 'b'] }, { tier: code }, { tier: `${code}.`, row: '0S' }, { tier: `${code}.`, row: ['9S', '0A'] },
    { tier: `${code}.`, row: ['S', 'A'] }, { tier: `${code}.`, row: ['', ''] }, { tier: `${code}.`, row: [`0${'가'.repeat(11)}`, '0A'] }, { tier: `${code}${'.'.repeat(8)}`, row: Array(9).fill('0S') }]) {
    assert.equal(readTierLink(query, ['x']), null, JSON.stringify(query));
  }
  const good = [{ name: 'S', color: 0, items: ['x', 'x', 'gone'] }, { name: '', color: 1, items: ['x'] }];
  assert.deepEqual(readTiers(JSON.stringify(good), ['x']).map(({ items }) => items), [['x'], []]);
  for (const text of [null, '', '{', 'null', '[]', '[null,null]', '[{},{}]', JSON.stringify(good.map((tier) => ({ ...tier, color: 99 })))]) assert.equal(readTiers(text, ['x']), null);
});

test('티어표는 이름과 사진 중 하나만 있어도 되고, 틀린 곳을 짚어 준다', () => {
  const slot = (name = '', photoId = null) => ({ name, photoId });
  const problem = (slots, title = '올해 본 애니') => tierProblem({ title, spoiler: false, slots });
  assert.equal(problem([slot('가'), slot('', 'p1'), slot('', 'p2'), slot()]), null);
  assert.equal(problem([slot('가')], ' 가 ').at, 'title');
  assert.deepEqual(problem([slot('가'), slot(), slot('나')]), { at: 1, message: '3개 이상 넣어 주세요.' });
  assert.deepEqual(problem([slot('가'), slot('', 'p1'), slot(' 가 ')]), { at: 2, message: '1번과 이름이 같아요. 다르게 적어 주세요.' });
  assert.equal(startTierDraft(null).slots.length, 8);
  assert.deepEqual([2, 3, 128, 129].map(validTierSize), [false, true, true, false]);
  assert.deepEqual([itemLabel('', 2), itemLabel('루피', 2)], ['3번', '루피']);
});

test('사진 수만큼 칸이 늘고, 128개를 넘는 사진은 몇 장인지 센다', () => {
  assert.deepEqual(photoPlaces([1, 3], 4, 1), { places: [1], extra: 0 });
  assert.deepEqual(photoPlaces([1, 3], 4, 4), { places: [1, 3, 4, 5], extra: 0 });
  const full = photoPlaces([0], 126, 8);
  assert.deepEqual([full.places, full.extra], [[0, 126, 127], 5]);
});

test('앞서 본 화면이 없으면 뒤로 가기는 한 단계 위로 간다', () => {
  for (const [path, parent] of [
    ['/', null], ['/episodes', '/'], ['/board', '/'], ['/me', '/'], ['/login', '/'], ['/add', '/'], ['/quiz', '/'], ['/anime/frieren', '/'], ['/none', '/'],
    ['/anime/frieren/episodes/1', '/anime/frieren'], ['/anime/frieren/quiz', '/anime/frieren'],
    ['/board/write', '/board'], ['/board/posts/a', '/board'], ['/board/reviews/a', '/board'], ['/board/posts/a/edit', '/board/posts/a'], ['/users/%EB%8D%95', '/board'],
    ['/quiz/ranking', '/quiz'], ['/worldcups', '/quiz'], ['/tiers', '/quiz'], ['/quiz/worldcup', '/worldcups'], ['/quiz/worldcup/results', '/quiz/worldcup'],
    ['/worldcups/new', '/worldcups'], ['/worldcups/a', '/worldcups'], ['/worldcups/a/edit', '/worldcups/a'], ['/worldcups/a/results', '/worldcups/a'],
    ['/tiers/strongest', '/tiers'], ['/tiers/a/edit', '/tiers/a'], ['/admin', '/me'], ['/admin/quiz/frieren', '/admin'],
  ]) assert.equal(backPath(path), parent, path);
});
