/**
 * 汽水音乐页面共用的播放 / 收藏 / 喜欢 / 下载逻辑（实验分支 feature/qishui-labs）。
 * 供歌单页、歌手页、电台页与歌曲详情抽屉使用，复用现有播放链路与本地 store。
 */
import { createDiscreteApi } from 'naive-ui';
import { computed, ref } from 'vue';

import { buildQishuiSong, fetchQishuiAudio, type QishuiRow } from '@/api/qishui';
import { useDownload } from '@/hooks/useDownload';
import { usePlayerStore } from '@/store/modules/player';
import { usePlaylistStore } from '@/store/modules/playlist';
import { useQishuiFavoritesStore } from '@/store/modules/qishuiFavorites';
import { useQishuiLikesStore } from '@/store/modules/qishuiLikes';
import { secondToMinute } from '@/utils';

import type { QishuiTrialAudioResponse, QishuiTrialTrack } from '../../../shared/qishuiTrial';

export const useQishuiPlayer = () => {
  const { message } = createDiscreteApi(['message']);
  const playerStore = usePlayerStore();
  const playlistStore = usePlaylistStore();
  const qishuiFavorites = useQishuiFavoritesStore();
  const qishuiLikes = useQishuiLikesStore();
  const { downloadMusic } = useDownload();

  const rows = ref<QishuiRow[]>([]);
  const audioRequests = new Map<string, Promise<QishuiTrialAudioResponse>>();
  const loadingId = ref('');
  const playingAllLoading = ref(false);

  const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));

  const currentQishuiId = computed(() => {
    const current = playerStore.currentSong;
    return current?.source === 'qishui' ? String(current.id) : '';
  });
  const isCurrentSong = (row: QishuiRow) => currentQishuiId.value === row.id;

  const applyAudio = (trackId: string, result: QishuiTrialAudioResponse) => {
    const row = rows.value.find((item) => item.id === trackId);
    if (!row) return;
    row.audio = result;
    // 已经在播放队列里的同一首歌补上直链，保证「下一首 / 上一首」能直接播放
    if (result.ok && result.url) {
      playlistStore.updateSong(buildQishuiSong(row, result));
    }
  };

  const ensureAudio = (trackId: string, force = false): Promise<QishuiTrialAudioResponse> => {
    if (force) audioRequests.delete(trackId);
    const cached = audioRequests.get(trackId);
    if (cached) {
      return cached.then((result) => {
        applyAudio(trackId, result);
        return result;
      });
    }
    const request = fetchQishuiAudio(trackId)
      .then((result) => {
        if (!result.ok || !result.url) audioRequests.delete(trackId);
        applyAudio(trackId, result);
        return result;
      })
      .catch(() => {
        audioRequests.delete(trackId);
        return { ok: false, error: '获取汽水音频地址失败' } as QishuiTrialAudioResponse;
      });
    audioRequests.set(trackId, request);
    return request;
  };

  /** 限定并发的批量预取（默认 3 并发） */
  const prefetchAudio = (list: QishuiRow[], concurrency = 3): Promise<void> => {
    const queue = list.map((item) => item.id);
    const worker = async () => {
      while (queue.length) {
        const next = queue.shift();
        if (next) await ensureAudio(next);
      }
    };
    return Promise.all(
      Array.from({ length: Math.min(concurrency, queue.length) }, () => worker())
    ).then(() => undefined);
  };

  // 预取音频只取前若干首，避免歌单上百首时一口气打满接口；未预取的曲目点播放时会即时取链
  const PREFETCH_LIMIT = 20;

  const setRows = (list: QishuiTrialTrack[], options: { prefetch?: boolean } = {}) => {
    rows.value = list.map((item) => ({ ...item }));
    if (options.prefetch !== false && rows.value.length) {
      void prefetchAudio(rows.value.slice(0, PREFETCH_LIMIT));
    }
  };

  const appendRows = (list: QishuiTrialTrack[], options: { prefetch?: boolean } = {}) => {
    const seen = new Set(rows.value.map((item) => item.id));
    const appended = list.filter((item) => !seen.has(item.id)).map((item) => ({ ...item }));
    if (!appended.length) return;
    rows.value = [...rows.value, ...appended];
    if (options.prefetch !== false) void prefetchAudio(appended.slice(0, PREFETCH_LIMIT));
  };

  const handlePlay = async (row: QishuiRow) => {
    if (loadingId.value === row.id) return;
    const wasPlayingSame = isCurrentSong(row) && playerStore.isPlay;
    if (!isCurrentSong(row)) loadingId.value = row.id;
    try {
      const audio = await ensureAudio(row.id, true);
      if (!audio.ok || !audio.url) {
        message.warning(audio.error || '该曲目暂时无法播放');
        return;
      }
      const latestRow = rows.value.find((item) => item.id === row.id) ?? row;
      // 只把已有直链的曲目放进播放列表，避免「下一首」落到没有地址的条目上
      const context = rows.value
        .filter((item) => item.audio?.ok && item.audio.url)
        .map((item) => buildQishuiSong(item, item.audio));
      const target =
        context.find((song) => String(song.id) === row.id) ?? buildQishuiSong(latestRow, audio);
      if (!context.some((song) => String(song.id) === row.id)) context.push(target);

      playerStore.prepareSongPlayback(target, context);
      await playerStore.setPlay(target);

      if (
        !wasPlayingSame &&
        latestRow.audio?.ok &&
        latestRow.audio.isPreview &&
        playerStore.isPlay
      ) {
        message.info(
          `《${latestRow.name}》是 VIP 曲目，只能播放试听片段（约 ${formatDuration(
            latestRow.audio.previewDurationMs || 0
          )}）`
        );
      }
    } catch (error) {
      console.error('[Qishui] play failed:', error);
      message.error('播放失败，请稍后重试');
    } finally {
      if (loadingId.value === row.id) loadingId.value = '';
    }
  };

  const handlePlayAll = async () => {
    if (!rows.value.length || playingAllLoading.value) return;
    playingAllLoading.value = true;
    try {
      const snapshot = [...rows.value];
      await prefetchAudio(snapshot, 4);
      const playable = snapshot.filter((item) => item.audio?.ok && item.audio.url);
      if (!playable.length) {
        message.warning('当前列表里没有可播放的曲目');
        return;
      }
      const songs = playable.map((item) => buildQishuiSong(item, item.audio));
      playerStore.setPlayList(songs);
      await playerStore.setPlay(songs[0]);
    } catch (error) {
      console.error('[Qishui] play all failed:', error);
      message.error('播放失败，请稍后重试');
    } finally {
      playingAllLoading.value = false;
    }
  };

  const handlePlayNext = async (row: QishuiRow) => {
    try {
      const audio = await ensureAudio(row.id, true);
      if (!audio.ok || !audio.url) {
        message.warning(audio.error || '该曲目暂时无法播放');
        return;
      }
      const latestRow = rows.value.find((item) => item.id === row.id) ?? row;
      playerStore.addToNextPlay(buildQishuiSong(latestRow, audio));
      message.success(`已将《${row.name}》添加到下一首播放`);
    } catch (error) {
      console.error('[Qishui] play next failed:', error);
      message.error('添加下一首播放失败，请稍后重试');
    }
  };

  const handleToggleFavorite = (row: QishuiRow) => {
    const favorited = qishuiFavorites.toggle(row);
    message.success(favorited ? `已收藏《${row.name}》` : `已取消收藏《${row.name}》`);
  };

  const handleToggleLike = (row: QishuiRow) => {
    const liked = qishuiLikes.toggle(row);
    message.success(liked ? `已喜欢《${row.name}》` : `已取消喜欢《${row.name}》`);
  };

  const handleDownload = async (row: QishuiRow) => {
    try {
      const audio = await ensureAudio(row.id, true);
      if (!audio.ok || !audio.url) {
        message.warning(audio.error || '该曲目暂时无法下载');
        return;
      }
      const latestRow = rows.value.find((item) => item.id === row.id) ?? row;
      await downloadMusic(buildQishuiSong(latestRow, audio));
    } catch (error) {
      console.error('[Qishui] download failed:', error);
      message.error('下载失败，请稍后重试');
    }
  };

  return {
    rows,
    loadingId,
    playingAllLoading,
    qishuiFavorites,
    qishuiLikes,
    isCurrentSong,
    ensureAudio,
    prefetchAudio,
    setRows,
    appendRows,
    handlePlay,
    handlePlayAll,
    handlePlayNext,
    handleToggleFavorite,
    handleToggleLike,
    handleDownload
  };
};
