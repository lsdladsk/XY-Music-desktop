import { computed } from 'vue';

import { songToQishuiTrack } from '@/api/qishui';
import { playMusic } from '@/hooks/MusicHook';
import { usePlayerStore } from '@/store/modules/player';
import { useQishuiFavoritesStore } from '@/store/modules/qishuiFavorites';

/**
 * 当前歌曲的收藏状态管理 composable
 */
export function useFavorite() {
  const playerStore = usePlayerStore();
  const qishuiFavorites = useQishuiFavoritesStore();

  /** 当前播放的是否为汽水曲目 */
  const isQishui = computed(() => playMusic?.value?.source === 'qishui');

  /** 当前歌曲是否已收藏 */
  const isFavorite = computed(() => {
    if (!playMusic?.value?.id) return false;
    // 汽水曲目：收藏状态保存在本机 qishuiFavorites，不混入网易云 favoriteList
    if (isQishui.value) return qishuiFavorites.isFavorite(String(playMusic.value.id));
    return playerStore.favoriteList.includes(playMusic.value.id);
  });

  /** 切换收藏状态 */
  const toggleFavorite = (e?: Event) => {
    e?.stopPropagation();
    const song = playMusic?.value;
    if (!song?.id) return;

    if (isQishui.value) {
      qishuiFavorites.toggle(songToQishuiTrack(song));
      return;
    }

    const favoriteId = song.id;
    if (isFavorite.value) {
      playerStore.removeFromFavorite(favoriteId);
    } else {
      playerStore.addToFavorite(favoriteId);
    }
  };

  return {
    isFavorite,
    toggleFavorite
  };
}
