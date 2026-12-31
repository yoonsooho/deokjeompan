import type Database from 'better-sqlite3';

/** 마이그레이션을 쓰기 전에 하나씩 늘어난 칸. 더 추가하지 않는다. 새 변경은 schema.ts와 마이그레이션 파일로 한다. */
const addedColumns = [
  ['accounts', 'news_seen_at', "TEXT NOT NULL DEFAULT ''"],
  ['accounts', 'email_hash', 'TEXT'],
  ['comments', 'parent_id', 'TEXT'],
  ['comments', 'deleted', 'INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))'],
  ['anime', 'added_by', 'TEXT'],
  ['reviews', 'account_id', 'TEXT REFERENCES accounts(id)'],
  ['reviews', 'badge_score', 'INTEGER'],
  ['reviews', 'badge_total', 'INTEGER'],
] as const;

/**
 * 마이그레이션을 쓰기 전의 DB(돌고 있던 서버, 예전 백업)를 첫 마이그레이션과 같은 모양으로 맞춘다.
 * 새 DB나 이미 마이그레이션을 쓰는 DB에서는 아무 일도 하지 않는다.
 */
export function upgradeLegacyDatabase(connection: Database.Database) {
  const tables = new Set(connection.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck().all());
  if (tables.has('__drizzle_migrations')) return;
  connection.transaction(() => {
    for (const [table, column, definition] of addedColumns) {
      if (!tables.has(table)) continue;
      const columns = connection.prepare('SELECT name FROM pragma_table_info(?)').pluck().all(table);
      if (columns.includes(column)) continue;
      connection.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      // 뱃지를 리뷰에 저장하기 전에 쓴 리뷰는 당시 뱃지를 알 수 없으니, 지금 가진 뱃지로 한 번 채워 둔다.
      if (column.startsWith('badge_') && tables.has('quiz_badges')) {
        connection.exec(`UPDATE reviews SET ${column} = (SELECT ${column.slice('badge_'.length)} FROM quiz_badges
          WHERE quiz_badges.account_id = reviews.account_id AND quiz_badges.anime_slug = reviews.anime_slug)`);
      }
    }
  }).immediate();
}
