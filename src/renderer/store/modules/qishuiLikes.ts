import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

import { getLocalStorageItem, setLocalStorageItem } from '@/utils/playerUtils';

import type { QishuiTrialTrack } from '../../../shared/qishuiTrial';

const STORAGE_KEY = 'qishuiLikes';

/**
 * 汽水音乐「喜欢」列表（仅保存在本机）。
 *
 * 与「收藏」（qishuiFavorites）分开：心形 = 收藏，大拇指 = 喜欢，
 * 两者互不影响，也不写入网易云账号。
 */
export const useQishuiLikesStore = defineStore('qishuiLikes', () => {
  const likes = ref<QishuiTrialTrack[]>(
    getLocalStorageItem<QishuiTrialTrack[]>(STORAGE_KEY, []).filter(
      (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
    )
  );

  const likeIds = computed(() => new Set(likes.value.map((item) => item.id)));

  const isLiked = (id: string) => likeIds.value.has(id);

  const add = (track: QishuiTrialTrack) => {
    if (likeIds.value.has(track.id)) return;
    // 只保存列表展示所需字段，不落音频直链（直链有时效）
    const snapshot: QishuiTrialTrack = {
      id: track.id,
      name: track.name,
      artists: track.artists,
      durationMs: track.durationMs,
      coverUrl: track.coverUrl
    };
    likes.value = [snapshot, ...likes.value];
    setLocalStorageItem(STORAGE_KEY, likes.value);
  };

  const remove = (id: string) => {
    likes.value = likes.value.filter((item) => item.id !== id);
    setLocalStorageItem(STORAGE_KEY, likes.value);
  };

  /** 切换喜欢状态，返回切换后是否为喜欢 */
  const toggle = (track: QishuiTrialTrack): boolean => {
    if (likeIds.value.has(track.id)) {
      remove(track.id);
      return false;
    }
    add(track);
    return true;
  };

  return { likes, isLiked, add, remove, toggle };
});
