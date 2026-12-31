import { defineConfig } from 'drizzle-kit';

/** `npm run db:generate -w @cutlog/api`가 schema.ts를 보고 drizzle/에 마이그레이션 파일을 만든다. */
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/common/schema.ts',
  out: './drizzle',
});
