/**
 * 猜你喜欢 · 喜欢/不喜欢 打分规则（纯函数，便于单测）
 *
 * 反馈全部存本地 localStorage，不涉及账号与数据库；
 * 权重随时间衰减（30 天半衰期），口味变化后旧反馈会逐渐失效。
 */

export type GuessVerdict = 'like' | 'dislike';

export interface GuessFeedbackEntry {
  id: number | string;
  name: string;
  artist: string;
  artistIds: number[];
  picUrl?: string;
  verdict: GuessVerdict;
  at: number;
}

/** 反馈权重半衰期：30 天 */
export const FEEDBACK_HALF_LIFE_DAYS = 30;

const DAY_MS = 86_400_000;

/** 衰减系数：30 天减半，60 天剩 1/4 */
export const feedbackDecay = (at: number, now: number = Date.now()): number => {
  const ageDays = Math.max(0, (now - at) / DAY_MS);
  return Math.pow(0.5, ageDays / FEEDBACK_HALF_LIFE_DAYS);
};

/** 按歌手累加权重：喜欢 +衰减系数，不喜欢 -衰减系数 */
export const buildArtistWeights = (
  entries: GuessFeedbackEntry[],
  now: number = Date.now()
): Map<number, number> => {
  const weights = new Map<number, number>();
  for (const entry of entries || []) {
    const delta = (entry.verdict === 'like' ? 1 : -1) * feedbackDecay(entry.at, now);
    for (const rawId of entry.artistIds || []) {
      const id = Number(rawId);
      if (!Number.isFinite(id) || id <= 0) continue;
      weights.set(id, (weights.get(id) || 0) + delta);
    }
  }
  return weights;
};

/** 歌手系数：喜欢越多越高（最高 2 倍），不喜欢压低（最低 0.25 倍） */
export const artistFactor = (weight: number = 0): number => {
  const clampedWeight = Math.max(-2.5, Math.min(3, weight));
  const factor = 1 + 0.35 * clampedWeight;
  return Math.max(0.25, Math.min(2, factor));
};

/** 单曲系数：喜欢加权（最高 1.6 倍），不喜欢降权（最低 0.15 倍），随时间衰减回落 */
export const songVerdictFactor = (
  verdict: GuessVerdict | null | undefined,
  at: number = 0,
  now: number = Date.now()
): number => {
  if (!verdict) return 1;
  const decay = feedbackDecay(at, now);
  if (verdict === 'like') return 1 + 0.6 * decay;
  return 1 - 0.85 * decay;
};

/** 种子权重：喜欢过的种子影响更大（1.5 倍），不喜欢的种子降低影响（0.2 倍） */
export const seedWeightForVerdict = (
  verdict: GuessVerdict | null | undefined,
  at: number = 0,
  now: number = Date.now()
): number => {
  if (!verdict) return 1;
  const decay = feedbackDecay(at, now);
  return (verdict === 'like' ? 1.5 : 0.2) * decay;
};

/** 候选歌曲最终得分：基础分 × 歌手系数 × 单曲系数 */
export const applyFeedbackToScore = (
  rawScore: number,
  artistIds: number[],
  artistWeights: Map<number, number>,
  verdict: GuessVerdict | null | undefined,
  at: number = 0,
  now: number = Date.now()
): number => {
  const weightSum = (artistIds || []).reduce(
    (sum, id) => sum + (artistWeights.get(Number(id)) || 0),
    0
  );
  return rawScore * artistFactor(weightSum) * songVerdictFactor(verdict, at, now);
};

/** 猜你喜欢默认占比：喜欢 5 : 收藏 3 : 播放历史 2 */
export const DEFAULT_GUESS_LIKED_WEIGHT = 5;
export const DEFAULT_GUESS_FAVORITE_WEIGHT = 3;
export const DEFAULT_GUESS_HISTORY_WEIGHT = 2;

export interface SeedWeightAllocation {
  liked: number;
  favorite: number;
  history: number;
}

/**
 * 按占比分配「喜欢 / 收藏 / 播放历史」三类种子的单首权重。
 * - 优先级：喜欢 > 收藏 > 播放历史。某类没有种子时不占用权重，
 *   剩余类别仍按各自配置的比例分配（例如没有喜欢时，收藏与历史按 3 : 2；
 *   只剩历史时由历史拿满）。
 * - 只有一类有种子：该类每首权重为 1（绝对值不影响排序）。
 * - 配置全为 0 / 非法时：回退到默认 5 : 3 : 2。
 */
export const allocateSeedWeights = (
  likedCount: number,
  favoriteCount: number,
  historyCount: number,
  likedWeight: number = DEFAULT_GUESS_LIKED_WEIGHT,
  favoriteWeight: number = DEFAULT_GUESS_FAVORITE_WEIGHT,
  historyWeight: number = DEFAULT_GUESS_HISTORY_WEIGHT
): SeedWeightAllocation => {
  const counts = {
    liked: Math.max(0, Number(likedCount) || 0),
    favorite: Math.max(0, Number(favoriteCount) || 0),
    history: Math.max(0, Number(historyCount) || 0)
  };
  const keys: Array<keyof SeedWeightAllocation> = ['liked', 'favorite', 'history'];
  const present = keys.filter((key) => counts[key] > 0);
  if (present.length === 0) return { liked: 0, favorite: 0, history: 0 };

  const sanitize = (value: number, fallback: number) =>
    Number.isFinite(value) && value >= 0 ? value : fallback;
  let weights: SeedWeightAllocation = {
    liked: sanitize(likedWeight, DEFAULT_GUESS_LIKED_WEIGHT),
    favorite: sanitize(favoriteWeight, DEFAULT_GUESS_FAVORITE_WEIGHT),
    history: sanitize(historyWeight, DEFAULT_GUESS_HISTORY_WEIGHT)
  };
  const availableTotal = present.reduce((sum, key) => sum + weights[key], 0);
  if (availableTotal <= 0) {
    weights = {
      liked: DEFAULT_GUESS_LIKED_WEIGHT,
      favorite: DEFAULT_GUESS_FAVORITE_WEIGHT,
      history: DEFAULT_GUESS_HISTORY_WEIGHT
    };
  }

  const result: SeedWeightAllocation = { liked: 0, favorite: 0, history: 0 };
  if (present.length === 1) {
    // 只有一类有种子时，该类的权重总和归一到 1
    const key = present[0];
    result[key] = 1 / counts[key];
    return result;
  }
  present.forEach((key) => {
    result[key] = weights[key] / counts[key];
  });
  return result;
};
