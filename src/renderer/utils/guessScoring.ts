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

/** 猜你喜欢默认占比：收藏 7 : 播放历史 3 */
export const DEFAULT_GUESS_FAVORITE_WEIGHT = 7;
export const DEFAULT_GUESS_HISTORY_WEIGHT = 3;

/**
 * 按占比分配「收藏」与「播放历史」两类种子的单首权重。
 * - 两类都有种子：总权重按配置分配（默认 7 : 3），再均摊到各类每首种子上；
 *   这样即使收藏数量远少于历史记录，收藏类整体仍占配置的比例。
 * - 只有一类有种子：该类每首权重为 1（绝对值不影响排序，最终得分是线性缩放）。
 * - 配置非法 / 都为 0：回退到默认 7 : 3。
 */
export const allocateSeedWeights = (
  favoriteCount: number,
  historyCount: number,
  favoriteWeight: number = DEFAULT_GUESS_FAVORITE_WEIGHT,
  historyWeight: number = DEFAULT_GUESS_HISTORY_WEIGHT
): { favorite: number; history: number } => {
  const hasFavorite = favoriteCount > 0;
  const hasHistory = historyCount > 0;
  if (!hasFavorite && !hasHistory) return { favorite: 0, history: 0 };
  if (!hasFavorite) return { favorite: 0, history: 1 };
  if (!hasHistory) return { favorite: 1, history: 0 };

  let fav = Number.isFinite(favoriteWeight) && favoriteWeight >= 0 ? favoriteWeight : 0;
  let hist = Number.isFinite(historyWeight) && historyWeight >= 0 ? historyWeight : 0;
  if (fav + hist <= 0) {
    fav = DEFAULT_GUESS_FAVORITE_WEIGHT;
    hist = DEFAULT_GUESS_HISTORY_WEIGHT;
  }
  return { favorite: fav / favoriteCount, history: hist / historyCount };
};
