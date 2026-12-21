import { describe, expect, it } from 'vitest';

import type { GuessFeedbackEntry } from '../src/renderer/utils/guessScoring';
import {
  allocateSeedWeights,
  applyFeedbackToScore,
  artistFactor,
  buildArtistWeights,
  feedbackDecay,
  seedWeightForVerdict,
  songVerdictFactor
} from '../src/renderer/utils/guessScoring';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 18);

const entry = (overrides: Partial<GuessFeedbackEntry>): GuessFeedbackEntry => ({
  id: 1,
  name: 'song',
  artist: 'artist',
  artistIds: [],
  verdict: 'like',
  at: NOW,
  ...overrides
});

describe('guessScoring · 喜欢/不喜欢打分', () => {
  it('反馈权重 30 天衰减一半，60 天剩 1/4', () => {
    expect(feedbackDecay(NOW, NOW)).toBeCloseTo(1);
    expect(feedbackDecay(NOW - 30 * DAY, NOW)).toBeCloseTo(0.5, 5);
    expect(feedbackDecay(NOW - 60 * DAY, NOW)).toBeCloseTo(0.25, 5);
  });

  it('歌手权重按喜欢 +、不喜欢 - 累加并带衰减', () => {
    const weights = buildArtistWeights(
      [
        entry({ id: 1, artistIds: [10], verdict: 'like', at: NOW }),
        entry({ id: 2, artistIds: [10], verdict: 'dislike', at: NOW - 30 * DAY }),
        entry({ id: 3, artistIds: [20, 30], verdict: 'like', at: NOW - 60 * DAY })
      ],
      NOW
    );
    expect(weights.get(10)).toBeCloseTo(0.5, 5);
    expect(weights.get(20)).toBeCloseTo(0.25, 5);
    expect(weights.get(30)).toBeCloseTo(0.25, 5);
    expect(weights.get(99)).toBeUndefined();
  });

  it('歌手系数：中性为 1，喜欢加分，不喜欢降权且有上下限', () => {
    expect(artistFactor(0)).toBe(1);
    expect(artistFactor(1)).toBeGreaterThan(1);
    expect(artistFactor(-1)).toBeLessThan(1);
    expect(artistFactor(-100)).toBe(0.25);
    expect(artistFactor(100)).toBe(2);
  });

  it('单曲系数：喜欢最多 1.6 倍，不喜欢最低 0.15 倍，未评分不变', () => {
    expect(songVerdictFactor(null, NOW, NOW)).toBe(1);
    expect(songVerdictFactor('like', NOW, NOW)).toBeCloseTo(1.6, 5);
    expect(songVerdictFactor('dislike', NOW, NOW)).toBeCloseTo(0.15, 5);
    expect(songVerdictFactor('like', NOW - 60 * DAY, NOW)).toBeCloseTo(1.15, 5);
    expect(songVerdictFactor('dislike', NOW - 60 * DAY, NOW)).toBeCloseTo(0.7875, 5);
  });

  it('种子权重：喜欢的种子更重，不喜欢的种子变轻但不为 0', () => {
    expect(seedWeightForVerdict(null, NOW, NOW)).toBe(1);
    expect(seedWeightForVerdict('like', NOW, NOW)).toBeCloseTo(1.5, 5);
    expect(seedWeightForVerdict('dislike', NOW, NOW)).toBeCloseTo(0.2, 5);
    expect(seedWeightForVerdict('dislike', NOW, NOW)).toBeGreaterThan(0);
  });

  it('综合得分：基础分 × 歌手系数 × 单曲系数', () => {
    const entries = [
      entry({ id: 1, artistIds: [10], verdict: 'like', at: NOW }),
      entry({ id: 2, artistIds: [20], verdict: 'dislike', at: NOW })
    ];
    const artistWeights = buildArtistWeights(entries, NOW);

    const neutral = applyFeedbackToScore(4, [30], artistWeights, undefined, 0, NOW);
    expect(neutral).toBeCloseTo(4, 5);

    const likedSameArtist = applyFeedbackToScore(4, [10], artistWeights, undefined, 0, NOW);
    expect(likedSameArtist).toBeGreaterThan(neutral);

    const dislikedSong = applyFeedbackToScore(4, [20], artistWeights, 'dislike', NOW, NOW);
    expect(dislikedSong).toBeLessThan(neutral * 0.3);

    const likedSong = applyFeedbackToScore(4, [10], artistWeights, 'like', NOW, NOW);
    expect(likedSong).toBeGreaterThan(neutral);
  });

  it('种子权重分配：默认收藏 7 : 历史 3，按占比均摊到每首种子', () => {
    const weights = allocateSeedWeights(2, 10);
    // 收藏总权重 7，历史总权重 3
    expect(weights.favorite * 2).toBeCloseTo(7, 5);
    expect(weights.history * 10).toBeCloseTo(3, 5);
    expect(weights.favorite).toBeGreaterThan(weights.history);
  });

  it('种子权重分配：自定义比例、单边为空与非法配置', () => {
    const custom = allocateSeedWeights(4, 4, 5, 5);
    expect(custom.favorite).toBeCloseTo(1.25, 5);
    expect(custom.history).toBeCloseTo(1.25, 5);

    expect(allocateSeedWeights(0, 10)).toEqual({ favorite: 0, history: 1 });
    expect(allocateSeedWeights(3, 0)).toEqual({ favorite: 1, history: 0 });
    expect(allocateSeedWeights(0, 0)).toEqual({ favorite: 0, history: 0 });

    const fallback = allocateSeedWeights(2, 10, 0, 0);
    expect(fallback.favorite * 2).toBeCloseTo(7, 5);
    expect(fallback.history * 10).toBeCloseTo(3, 5);

    const negative = allocateSeedWeights(2, 10, -1, -5);
    expect(negative.favorite * 2).toBeCloseTo(7, 5);
    expect(negative.history * 10).toBeCloseTo(3, 5);
  });
});
