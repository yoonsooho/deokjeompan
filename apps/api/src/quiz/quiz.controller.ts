import { BadRequestException, Body, ConflictException, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import type { AnimeQuiz, QuizFeedback, QuizQuestion, QuizResult } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { badgeFromScore, BadgesService } from './badges.service';
import { CatalogService } from '../anime/catalog.service';
import { QuizService } from './quiz.service';

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function findQuiz(catalog: CatalogService, quizzes: QuizService, slug: string) {
  const work = catalog.find(slug);
  const content = quizzes.find(slug);
  if (!work || !content) throw new NotFoundException('작품 퀴즈를 찾을 수 없어요.');

  const { title, cover } = work;
  // 정답을 구분할 수 있는 값(순서 포함)을 넣으면, 보기를 바꿔 가며 맞춰 보아 정답을 알아낼 수 있다.
  const quizVersion = hash(JSON.stringify(content.map(([prompt, answer, wrong]) => [prompt, [answer, ...wrong].sort()])));
  const questions = content.map(([prompt, answer, wrong], index) => {
    const id = `q${index + 1}`;
    const optionId = (label: string) => hash(`${slug}/${id}/${label}`);
    return {
      id,
      prompt,
      options: [answer, ...wrong].map((label) => ({ id: optionId(label), label })),
      correctOptionId: optionId(answer),
    };
  });
  return { anime: { slug, title, cover }, quizVersion, questions };
}

@Controller('anime/:slug/quiz')
export class QuizController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly badges: BadgesService,
    private readonly catalog: CatalogService,
    private readonly quizzes: QuizService,
  ) {}

  @Get()
  questions(@Param('slug') slug: string, @Headers('authorization') authorization?: string): AnimeQuiz {
    // 가입하지 않아도 풀어 볼 수 있다. 뱃지만 저장되지 않는다.
    const account = this.accounts.findAccount(authorization);
    const quiz = findQuiz(this.catalog, this.quizzes, slug);
    const questions: QuizQuestion[] = shuffle(quiz.questions).map(({ id, prompt, options }) => ({
      id, prompt, options: shuffle(options),
    }));
    return {
      quizVersion: quiz.quizVersion,
      anime: quiz.anime,
      questions,
      bestBadge: account && this.badges.get(account.id, slug),
    };
  }

  @Post('attempts')
  @HttpCode(200)
  grade(
    @Param('slug') slug: string,
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
  ): QuizResult {
    const account = this.accounts.findAccount(authorization);
    const quiz = findQuiz(this.catalog, this.quizzes, slug);
    const fields = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
    if (typeof fields.quizVersion !== 'string') throw new BadRequestException('퀴즈 정보가 올바르지 않아요.');
    if (fields.quizVersion !== quiz.quizVersion) throw new ConflictException('문제가 바뀌었어요. 새로고침해서 다시 시작해 주세요.');
    if (!Array.isArray(fields.choices) || fields.choices.length !== quiz.questions.length) {
      throw new BadRequestException('모든 문제의 답을 골라 주세요.');
    }

    const choices = new Map<string, string>();
    for (const item of fields.choices) {
      if (typeof item?.questionId !== 'string' || typeof item?.optionId !== 'string' || choices.has(item.questionId)) {
        throw new BadRequestException('중복된 답이나 올바르지 않은 선택이 있어요.');
      }
      choices.set(item.questionId, item.optionId);
    }

    let score = 0;
    const feedback: QuizFeedback[] = quiz.questions.map(({ id, options, correctOptionId }) => {
      const optionId = choices.get(id);
      if (!optionId || !options.some((option) => option.id === optionId)) {
        throw new BadRequestException('문제에 있는 보기에서 답을 골라 주세요.');
      }
      if (optionId === correctOptionId) score++;
      return { questionId: id, optionId, correctOptionId };
    });
    const total = quiz.questions.length;
    const badge = badgeFromScore(score, total);
    return {
      saved: account !== null,
      badge,
      bestBadge: account ? this.badges.award(account.id, slug, score, total) : badge,
      feedback,
    };
  }
}
