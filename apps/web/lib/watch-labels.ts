import type { WatchStatus } from '@cutlog/contracts';

export const watchLabels: readonly (readonly [WatchStatus, string])[] = [['want', '보고 싶어요'], ['watching', '보는 중'], ['done', '다 봤어요']];
