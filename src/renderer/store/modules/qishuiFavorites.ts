import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

import { getLocalStorageItem, setLocalStorageItem } from '@/utils/playerUtils';

import type { QishuiTrialTrack } from '../../../shared/qishuiTrial';

const STORAGE_KEY = 'qishuiFavorites';

/**
 * 汽水音乐「喜欢」列表（仅保存在本机）。
 *
 * 汽水曲目 ID 不属于网易云，写入主收藏列表（favoriteList）会让收藏页按网易云接口
 * 查不到这些歌，因此单独存放完整的曲目快照，只服务汽水页面与后续扩展。
 */
export const useQishuiFavoritesStore = defineStore('qishuiFavorites', () => {
  const favorites = ref<QishuiTrialTrack[]>(
    getLocalStorageItem<QishuiTrialTrack[]>(STORAGE_KEY, []).filter(
      (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
    )
  );

  const favoriteIds = computed(() => new Set(favorites.value.map((item) => item.id)));
  const count = computed(() => favorites.value.length);

  const isFavorite = (id: string) => favoriteIds.value.has(id);

  const add = (track: QishuiTrialTrack) => {
    if (favoriteIds.value.has(track.id)) return;
    // 只保存列表展示所需字段，不落音频直链（直链有时效）
    const snapshot: QishuiTrialTrack = {
      id: track.id,
      name: track.name,
      artists: track.artists,
      durationMs: track.durationMs,
      coverUrl: track.coverUrl
    };
    favorites.value = [snapshot, ...favorites.value];
    setLocalStorageItem(STORAGE_KEY, favorites.value);
  };

  const remove = (id: string) => {
    favorites.value = favorites.value.filter((item) => item.id !== id);
    setLocalStorageItem(STORAGE_KEY, favorites.value);
  };

  /** 切换喜欢状态，返回切换后是否为喜欢 */
  const toggle = (track: QishuiTrialTrack): boolean => {
    if (favoriteIds.value.has(track.id)) {
      remove(track.id);
      return false;
    }
    add(track);
    return true;
  };

  return { favorites, count, isFavorite, add, remove, toggle };
});
