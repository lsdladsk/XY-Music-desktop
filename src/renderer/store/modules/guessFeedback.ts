import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

import type { SongResult } from '@/types/music';
import type { GuessFeedbackEntry, GuessVerdict } from '@/utils/guessScoring';

/**
 * 猜你喜欢 · 评分记录（仅本地 localStorage，键名 guess-feedback）
 * 与收藏（favoriteList）、原有“不喜欢”列表（dislikeList）完全独立，互不影响。
 */
const STORAGE_KEY = 'guess-feedback';

const loadEntries = (): Record<string, GuessFeedbackEntry> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const entries = parsed?.entries ?? parsed;
    if (!entries || typeof entries !== 'object') return {};
    return entries as Record<string, GuessFeedbackEntry>;
  } catch (error) {
    console.warn('读取猜你喜欢评分失败:', error);
    return {};
  }
};

export const useGuessFeedbackStore = defineStore('guessFeedback', () => {
  const entries = ref<Record<string, GuessFeedbackEntry>>(loadEntries());

  const persist = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, entries: entries.value }));
    } catch (error) {
      console.warn('保存猜你喜欢评分失败:', error);
    }
  };

  const getVerdict = (id: number | string): GuessVerdict | null =>
    entries.value[String(id)]?.verdict ?? null;

  /**
   * 记录评分：再次点击同一评价视为取消（方便纠正误点）。
   * 只影响猜你喜欢的推荐权重，不写入收藏、不写入播放历史。
   */
  const rate = (song: SongResult, verdict: GuessVerdict) => {
    const key = String(song.id);
    const existing = entries.value[key];
    if (existing?.verdict === verdict) {
      const next = { ...entries.value };
      delete next[key];
      entries.value = next;
      persist();
      return;
    }

    const rawSong = song as any;
    const ar: any[] = rawSong.ar || rawSong.artists || [];
    const artistIds = ar
      .map((artist) => Number(artist?.id))
      .filter((id) => Number.isFinite(id) && id > 0);

    entries.value = {
      ...entries.value,
      [key]: {
        id: song.id,
        name: song.name || '',
        artist: ar
          .map((artist) => artist?.name)
          .filter(Boolean)
          .join(' / '),
        artistIds,
        picUrl: song.picUrl || song.al?.picUrl || '',
        verdict,
        at: Date.now()
      }
    };
    persist();
  };

  const list = computed(() => Object.values(entries.value));

  return {
    entries,
    list,
    getVerdict,
    rate
  };
});
