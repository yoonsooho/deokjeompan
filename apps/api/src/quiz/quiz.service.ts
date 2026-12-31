import { BadRequestException, Injectable } from '@nestjs/common';
import { CutlogDatabase } from '../common/database';
import { quizContent, type Question } from './quiz-content';

export const questionCount = 5;

/** 관리자가 보낸 퀴즈를 확인한다: 5문제, 문제마다 서로 다른 보기 4개 */
export function parseQuestions(body: unknown): Question[] {
  const list = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).questions : undefined;
  if (!Array.isArray(list) || list.length !== questionCount) throw new BadRequestException(`문제를 ${questionCount}개 만들어 주세요.`);
  return list.map((item: unknown, index) => {
    const fields = typeof item === 'object' && item !== null ? item as Record<string, unknown> : {};
    const read = (value: unknown, label: string, max: number) => {
      const text = typeof value === 'string' ? value.trim() : '';
      if (!text || text.length > max) throw new BadRequestException(`${index + 1}번 ${label} 1~${max}자로 입력해 주세요.`);
      return text;
    };
    const prompt = read(fields.prompt, '문제를', 200);
    const answer = read(fields.answer, '정답을', 80);
    const wrong = Array.isArray(fields.wrong) ? fields.wrong : [];
    if (wrong.length !== 3) throw new BadRequestException(`${index + 1}번 오답을 3개 입력해 주세요.`);
    const [first, second, third] = wrong.map((value) => read(value, '오답을', 80));
    if (new Set([answer, first, second, third]).size !== 4) throw new BadRequestException(`${index + 1}번 보기가 서로 겹쳐요.`);
    return [prompt, answer, [first, second, third]];
  });
}

/** 작품별 퀴즈를 DB에서 관리한다. */
@Injectable()
export class QuizService {
  private readonly database: CutlogDatabase['connection'];

  constructor(storage: CutlogDatabase) {
    this.database = storage.connection;
    const insert = this.database.prepare('INSERT INTO quizzes (anime_slug, questions, updated_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING');
    for (const [slug, questions] of Object.entries(quizContent)) insert.run(slug, JSON.stringify(questions), new Date().toISOString());
  }

  find(slug: string): Question[] | null {
    const row = this.database.prepare('SELECT questions FROM quizzes WHERE anime_slug = ?').get(slug) as unknown as { questions: string } | undefined;
    return row ? JSON.parse(row.questions) as Question[] : null;
  }

  save(slug: string, questions: Question[]) {
    this.database.prepare(`
      INSERT INTO quizzes (anime_slug, questions, updated_at) VALUES (?, ?, ?)
      ON CONFLICT (anime_slug) DO UPDATE SET questions = excluded.questions, updated_at = excluded.updated_at
    `).run(slug, JSON.stringify(questions), new Date().toISOString());
  }

  remove(slug: string) {
    this.database.prepare('DELETE FROM quizzes WHERE anime_slug = ?').run(slug);
  }
}
