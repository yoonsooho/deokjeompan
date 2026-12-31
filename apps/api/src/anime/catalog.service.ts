import { Injectable, NotFoundException } from '@nestjs/common';
import { seedCatalog, type CatalogEntry } from './catalog';
import { CutlogDatabase } from '../common/database';
import { koreanTitles } from './korean-titles';
import { preparedWorks } from './prepared-works';

interface AnimeRow {
  slug: string;
  anilist_id: number | null;
  title: string;
  original_title: string;
  aliases: string;
  year: number;
  genres: string;
  episode_count: number;
  cover: string;
  description: string;
  source: 'seed' | 'anilist';
  has_quiz: number;
}

const selectAnime = 'SELECT anime.*, EXISTS (SELECT 1 FROM quizzes WHERE anime_slug = anime.slug) AS has_quiz FROM anime';

export type Anime = CatalogEntry & { hasQuiz: boolean; source: AnimeRow['source'] };

/** AniList 데이터를 덕점판 작품 형태로 바꾼 값 (slug는 저장할 때 정한다) */
export type AnimeImport = Omit<CatalogEntry, 'slug'> & { anilistId: number; romajiTitle: string };

function toAnime(row: AnimeRow): Anime {
  return {
    slug: row.slug,
    anilistId: row.anilist_id,
    title: row.title,
    originalTitle: row.original_title,
    aliases: JSON.parse(row.aliases) as string[],
    year: row.year,
    genres: JSON.parse(row.genres) as string[],
    episodeCount: row.episode_count,
    cover: row.cover,
    description: row.description,
    source: row.source,
    hasQuiz: Boolean(row.has_quiz),
  };
}

function slugify(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

/** 작품 목록을 DB에서 관리한다. 기본 작품은 처음 실행할 때 한 번 넣는다. */
@Injectable()
export class CatalogService {
  private readonly database: CutlogDatabase['connection'];

  constructor(storage: CutlogDatabase) {
    this.database = storage.connection;
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS anime (
        slug TEXT PRIMARY KEY,
        anilist_id INTEGER UNIQUE,
        title TEXT NOT NULL,
        original_title TEXT NOT NULL,
        aliases TEXT NOT NULL,
        year INTEGER NOT NULL,
        genres TEXT NOT NULL,
        episode_count INTEGER NOT NULL CHECK (episode_count >= 0),
        cover TEXT NOT NULL,
        description TEXT NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('seed', 'anilist')),
        created_at TEXT NOT NULL
      ) STRICT;
      -- 관리자가 지운 작품. 매일 도는 자동 추가가 되살리지 않게 기억해 둔다.
      CREATE TABLE IF NOT EXISTS removed_anime (anilist_id INTEGER PRIMARY KEY) STRICT;
    `);
    // 회원이 추가한 작품이면 그 계정 id
    const columns = this.database.prepare('PRAGMA table_info(anime)').all();
    if (!columns.some((column) => column.name === 'added_by')) this.database.exec('ALTER TABLE anime ADD COLUMN added_by TEXT');
    const insert = this.database.prepare(`
      INSERT INTO anime (slug, anilist_id, title, original_title, aliases, year, genres, episode_count, cover, description, source, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed', ?)
      ON CONFLICT DO NOTHING
    `);
    const now = new Date().toISOString();
    for (const entry of seedCatalog) {
      insert.run(entry.slug, entry.anilistId, entry.title, entry.originalTitle, JSON.stringify(entry.aliases),
        entry.year, JSON.stringify(entry.genres), entry.episodeCount, entry.cover, entry.description, now);
    }
    this.fillKoreanTitles();
  }

  /** 한국 제목을 준비하기 전에 가져온 작품 중 아직 한글이 없는 제목을 고친다. 관리자가 한글로 고친 제목은 건드리지 않는다. */
  private fillKoreanTitles() {
    const rows = this.database.prepare("SELECT slug, anilist_id, title FROM anime WHERE source = 'anilist'").all() as
      unknown as Pick<AnimeRow, 'slug' | 'anilist_id' | 'title'>[];
    for (const row of rows) {
      const korean = row.anilist_id === null ? undefined : koreanTitles[row.anilist_id];
      if (korean && !/\p{Script=Hangul}/u.test(row.title)) this.updateTitle(row.slug, korean);
    }
  }

  /** 기본 작품이 먼저, 가져온 작품은 가져온 순서대로 */
  list(): Anime[] {
    return (this.database.prepare(`${selectAnime} ORDER BY rowid`).all() as unknown as AnimeRow[]).map(toAnime);
  }

  find(slug: string): Anime | null {
    const row = this.database.prepare(`${selectAnime} WHERE slug = ?`).get(slug) as unknown as AnimeRow | undefined;
    return row ? toAnime(row) : null;
  }

  require(slug: string): Anime {
    const anime = this.find(slug);
    if (!anime) throw new NotFoundException('작품을 찾을 수 없어요.');
    return anime;
  }

  /** anilistId → slug (이미 가져온 작품인지 표시할 때 쓴다) */
  slugsByAnilistId(ids: number[]): Map<number, string> {
    if (!ids.length) return new Map();
    const rows = this.database.prepare(
      `SELECT anilist_id, slug FROM anime WHERE anilist_id IN (${ids.map(() => '?').join(',')})`,
    ).all(...ids) as unknown as { anilist_id: number; slug: string }[];
    return new Map(rows.map((row) => [row.anilist_id, row.slug]));
  }

  anilistIdsToRefresh(): number[] {
    return (this.database.prepare(`SELECT anilist_id FROM anime WHERE source = 'anilist' ORDER BY rowid`).all() as
      unknown as { anilist_id: number }[]).map((row) => row.anilist_id);
  }

  /** 새 작품이면 추가하고, 이미 있으면 그대로 돌려준다. */
  import(data: AnimeImport, addedBy: string | null = null): Anime {
    const existing = this.slugsByAnilistId([data.anilistId]).get(data.anilistId);
    if (existing) return this.require(existing);

    this.database.prepare('DELETE FROM removed_anime WHERE anilist_id = ?').run(data.anilistId);
    const base = slugify(data.romajiTitle) || 'anime';
    const slug = this.find(base) ? `${base}-${data.anilistId}` : base;
    this.database.prepare(`
      INSERT INTO anime (slug, anilist_id, title, original_title, aliases, year, genres, episode_count, cover, description, source, created_at, added_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'anilist', ?, ?)
    `).run(slug, data.anilistId, data.title, data.originalTitle, JSON.stringify(data.aliases), data.year,
      JSON.stringify(data.genres), data.episodeCount, data.cover, data.description, new Date().toISOString(), addedBy);
    const quiz = preparedWorks[data.anilistId]?.quiz;
    if (quiz) {
      this.database.prepare('INSERT INTO quizzes (anime_slug, questions, updated_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
        .run(slug, JSON.stringify(quiz), new Date().toISOString());
    }
    return this.require(slug);
  }

  /** 제목을 한국어로 다듬을 때 쓴다. 새로고침해도 유지된다. */
  updateTitle(slug: string, title: string) {
    this.database.prepare('UPDATE anime SET title = ? WHERE slug = ?').run(title, slug);
  }

  /** 이 계정이 최근 24시간 동안 추가한 작품 수 */
  addedInLastDay(accountId: string): number {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const row = this.database.prepare('SELECT COUNT(*) AS count FROM anime WHERE added_by = ? AND created_at > ?').get(accountId, since) as unknown as { count: number };
    return row.count;
  }

  /** 탈퇴한 회원이 추가한 작품은 남기고 누가 추가했는지만 지운다. */
  forgetContributor(accountId: string) {
    this.database.prepare('UPDATE anime SET added_by = NULL WHERE added_by = ?').run(accountId);
  }

  /** 회원이 추가한 작품의 slug → 닉네임 */
  contributors(): Map<string, string> {
    const rows = this.database.prepare('SELECT anime.slug, accounts.nickname FROM anime JOIN accounts ON accounts.id = anime.added_by').all() as
      unknown as { slug: string; nickname: string }[];
    return new Map(rows.map((row) => [row.slug, row.nickname]));
  }

  removedIds(): Set<number> {
    const rows = this.database.prepare('SELECT anilist_id FROM removed_anime').all() as unknown as { anilist_id: number }[];
    return new Set(rows.map((row) => row.anilist_id));
  }

  remove(slug: string) {
    this.database.prepare("INSERT OR IGNORE INTO removed_anime SELECT anilist_id FROM anime WHERE slug = ? AND source = 'anilist'").run(slug);
    this.database.prepare('DELETE FROM quizzes WHERE anime_slug = ?').run(slug);
    this.database.prepare('DELETE FROM watchlist WHERE anime_slug = ?').run(slug);
    this.database.prepare("DELETE FROM anime WHERE slug = ? AND source = 'anilist'").run(slug);
  }

  /**
   * 방영 중인 작품의 화수처럼 바뀌는 값만 갱신한다.
   * 제목·줄거리는 나중에 직접 다듬을 수 있게 덮어쓰지 않는다.
   */
  refresh(data: AnimeImport): boolean {
    const result = this.database.prepare(`
      UPDATE anime SET episode_count = ?, cover = ?, year = ?, genres = ?
      WHERE anilist_id = ? AND source = 'anilist'
        AND (episode_count, cover, year, genres) IS NOT (?, ?, ?, ?)
    `).run(data.episodeCount, data.cover, data.year, JSON.stringify(data.genres), data.anilistId,
      data.episodeCount, data.cover, data.year, JSON.stringify(data.genres));
    return Number(result.changes) > 0;
  }
}
