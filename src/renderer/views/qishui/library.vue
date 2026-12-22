<template>
  <div class="qishui-page h-full w-full bg-white dark:bg-black transition-colors duration-500">
    <n-scrollbar class="h-full">
      <div class="qishui-content pb-32">
        <!-- Header -->
        <section class="page-padding-x pt-1 pb-5">
          <h1
            ref="titleElRef"
            class="text-3xl md:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white mb-1"
          >
            {{ tabTitle }}
          </h1>
          <p class="text-xs text-neutral-400 mt-1">
            仅保存在本机，不写入网易云账号，也不会同步到其他设备。
          </p>

          <div class="qs-tabs mt-5">
            <button
              class="qs-tab"
              :class="{ 'qs-tab--on': activeTab === 'favorite' }"
              @click="switchTab('favorite')"
            >
              <i class="ri-heart-3-line" />
              <span>我的收藏</span>
              <em>{{ qishuiFavorites.favorites.length }}</em>
            </button>
            <button
              class="qs-tab"
              :class="{ 'qs-tab--on': activeTab === 'like' }"
              @click="switchTab('like')"
            >
              <i class="ri-thumb-up-line" />
              <span>我喜欢</span>
              <em>{{ qishuiLikes.likes.length }}</em>
            </button>
            <div class="qs-tabs-spacer"></div>
            <button
              v-if="viewRows.length"
              class="play-all-btn"
              :disabled="playingAllLoading"
              @click="handlePlayAll"
            >
              <n-spin v-if="playingAllLoading" :size="14" />
              <i v-else class="ri-play-circle-line text-lg" />
              <span>{{ playingAllLoading ? '准备播放列表' : '播放全部' }}</span>
            </button>
          </div>
        </section>

        <section class="page-padding-x">
          <!-- Empty -->
          <div v-if="!viewRows.length" class="qs-state">
            <i
              class="text-5xl opacity-20"
              :class="activeTab === 'favorite' ? 'ri-heart-3-line' : 'ri-thumb-up-line'"
            />
            <p class="text-neutral-600 dark:text-neutral-300">
              {{ activeTab === 'favorite' ? '还没有收藏任何汽水曲目' : '还没有喜欢任何汽水曲目' }}
            </p>
            <p class="text-xs text-neutral-400">
              去汽水搜索页，点曲目旁的心形收藏，或右键选择「喜欢」
            </p>
            <button class="qs-retry-btn" @click="goSearch">
              <i class="ri-search-line" /> 去汽水搜索
            </button>
          </div>

          <!-- List -->
          <div v-else class="qs-list">
            <qishui-song-row
              v-for="(row, index) in viewRows"
              :key="row.id"
              :row="row"
              :index="index"
              :active="isCurrentSong(row)"
              :playing="isCurrentSong(row) && playerStore.isPlay"
              :loading="loadingId === row.id"
              :favorite="qishuiFavorites.isFavorite(row.id)"
              :liked="qishuiLikes.isLiked(row.id)"
              @play="handlePlay(row)"
              @play-next="handlePlayNext(row)"
              @toggle-favorite="handleToggleFavorite(row)"
              @toggle-like="handleToggleLike(row)"
              @download="handleDownload(row)"
            />
          </div>
        </section>
      </div>
    </n-scrollbar>
    <play-bottom />
  </div>
</template>

<script lang="ts" setup>
import { createDiscreteApi } from 'naive-ui';
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { buildQishuiSong, fetchQishuiAudio, type QishuiRow } from '@/api/qishui';
import PlayBottom from '@/components/common/PlayBottom.vue';
import { useDownload } from '@/hooks/useDownload';
import { useScrollTitle } from '@/hooks/useScrollTitle';
import { usePlayerStore } from '@/store/modules/player';
import { useQishuiFavoritesStore } from '@/store/modules/qishuiFavorites';
import { useQishuiLikesStore } from '@/store/modules/qishuiLikes';
import { secondToMinute } from '@/utils';

import type { QishuiTrialAudioResponse, QishuiTrialTrack } from '../../../shared/qishuiTrial';
import QishuiSongRow from './components/QishuiSongRow.vue';

defineOptions({
  name: 'QishuiLibrary'
});

const { message } = createDiscreteApi(['message']);

const route = useRoute();
const router = useRouter();
const playerStore = usePlayerStore();
const qishuiFavorites = useQishuiFavoritesStore();
const qishuiLikes = useQishuiLikesStore();
const { downloadMusic } = useDownload();

type LibraryTab = 'favorite' | 'like';

const activeTab = ref<LibraryTab>('favorite');
const loadingId = ref('');
const playingAllLoading = ref(false);

const titleElRef = ref<HTMLElement | null>(null);
const tabTitle = computed(() => (activeTab.value === 'favorite' ? '汽水收藏' : '汽水喜欢'));
useScrollTitle(tabTitle, titleElRef);

const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));

const currentQishuiId = computed(() => {
  const current = playerStore.currentSong;
  return current?.source === 'qishui' ? String(current.id) : '';
});
const isCurrentSong = (row: QishuiRow) => currentQishuiId.value === row.id;

// 当前 tab 对应的本地列表快照（收藏 / 喜欢 两个 store 都不保存音频直链）
const sourceTracks = computed<QishuiTrialTrack[]>(() =>
  activeTab.value === 'favorite' ? qishuiFavorites.favorites : qishuiLikes.likes
);

// ==================== 音频地址解析（按曲目缓存） ====================

const audioMap = reactive(new Map<string, QishuiTrialAudioResponse>());
const audioRequests = new Map<string, Promise<QishuiTrialAudioResponse>>();

const viewRows = computed<QishuiRow[]>(() =>
  sourceTracks.value.map((track) => ({ ...track, audio: audioMap.get(track.id) }))
);

const ensureAudio = (trackId: string): Promise<QishuiTrialAudioResponse> => {
  const cached = audioRequests.get(trackId);
  if (cached) return cached;
  const request = fetchQishuiAudio(trackId)
    .then((result) => {
      if (!result.ok || !result.url) audioRequests.delete(trackId);
      audioMap.set(trackId, result);
      return result;
    })
    .catch(() => {
      audioRequests.delete(trackId);
      return { ok: false, error: '获取汽水音频地址失败' } as QishuiTrialAudioResponse;
    });
  audioRequests.set(trackId, request);
  return request;
};

/**
 * 播放前强制向主进程要一次最新地址：收藏页可能停留很久，
 * 内存里的代理地址过期后必须换新链，不能复用旧缓存。（主进程 3 分钟内会直接返回缓存，开销很小）
 */
const refreshAudio = (trackId: string): Promise<QishuiTrialAudioResponse> => {
  audioRequests.delete(trackId);
  return ensureAudio(trackId);
};

/** 收藏/喜欢列表预取音频地址（3 并发），让行内尽快显示「完整 / 试听 / 码率」 */
const prefetchAudio = (rows: QishuiRow[]) => {
  const queue = rows.map((row) => row.id);
  const worker = async () => {
    while (queue.length) {
      const next = queue.shift();
      if (!next) return;
      await ensureAudio(next);
    }
  };
  void Promise.all([worker(), worker(), worker()]);
};

watch(
  () => viewRows.value.map((row) => row.id).join(','),
  () => {
    const pending = viewRows.value.filter((row) => !audioRequests.has(row.id));
    if (pending.length) prefetchAudio(pending);
  },
  { immediate: true }
);

// ==================== 路由 tab 同步 ====================

const applyTabFromQuery = () => {
  activeTab.value = String(route.query.tab ?? '') === 'like' ? 'like' : 'favorite';
};

const switchTab = (tab: LibraryTab) => {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  void router.replace({ name: 'qishui-library', query: { tab } });
};

watch(
  () => route.query.tab,
  () => {
    if (route.name === 'qishui-library') applyTabFromQuery();
  }
);

onMounted(applyTabFromQuery);
onActivated(applyTabFromQuery);

const goSearch = () => {
  void router.push({ name: 'qishui' });
};

// ==================== 播放 / 收藏 / 下载 ====================

const toTrack = (row: QishuiRow): QishuiTrialTrack => ({
  id: row.id,
  name: row.name,
  artists: row.artists,
  durationMs: row.durationMs,
  coverUrl: row.coverUrl
});

const handlePlay = async (row: QishuiRow) => {
  if (loadingId.value === row.id) return;
  const wasPlayingSame = isCurrentSong(row) && playerStore.isPlay;
  if (!isCurrentSong(row)) loadingId.value = row.id;
  try {
    const audio = await refreshAudio(row.id);
    if (!audio.ok || !audio.url) {
      message.warning(audio.error || '该曲目暂时无法播放');
      return;
    }
    const latestRow = viewRows.value.find((item) => item.id === row.id) ?? row;
    // 只把已有直链的曲目放进播放列表，避免「下一首」落到没有地址的条目上
    const context = viewRows.value
      .filter((item) => {
        const itemAudio = audioMap.get(item.id);
        return itemAudio?.ok && itemAudio.url;
      })
      .map((item) => buildQishuiSong(item, audioMap.get(item.id)));
    const target =
      context.find((song) => String(song.id) === row.id) ?? buildQishuiSong(latestRow, audio);
    if (!context.some((song) => String(song.id) === row.id)) context.push(target);

    playerStore.prepareSongPlayback(target, context);
    await playerStore.setPlay(target);

    if (!wasPlayingSame && latestRow.audio?.ok && latestRow.audio.isPreview && playerStore.isPlay) {
      message.info(
        `《${latestRow.name}》是 VIP 曲目，只能播放试听片段（约 ${formatDuration(
          latestRow.audio.previewDurationMs || 0
        )}）`
      );
    }
  } catch (error) {
    console.error('[QishuiLibrary] play failed:', error);
    message.error('播放失败，请稍后重试');
  } finally {
    if (loadingId.value === row.id) loadingId.value = '';
  }
};

const handlePlayAll = async () => {
  if (!viewRows.value.length || playingAllLoading.value) return;
  playingAllLoading.value = true;
  try {
    const snapshot = [...viewRows.value];
    await Promise.all(snapshot.map((item) => ensureAudio(item.id)));
    const playable = snapshot.filter((item) => {
      const audio = audioMap.get(item.id);
      return Boolean(audio?.ok && audio.url);
    });
    if (!playable.length) {
      message.warning('当前列表里没有可播放的曲目');
      return;
    }
    const songs = playable.map((item) => buildQishuiSong(item, audioMap.get(item.id)));
    playerStore.setPlayList(songs);
    await playerStore.setPlay(songs[0]);
  } catch (error) {
    console.error('[QishuiLibrary] play all failed:', error);
    message.error('播放失败，请稍后重试');
  } finally {
    playingAllLoading.value = false;
  }
};

const handlePlayNext = async (row: QishuiRow) => {
  try {
    const audio = await refreshAudio(row.id);
    if (!audio.ok || !audio.url) {
      message.warning(audio.error || '该曲目暂时无法播放');
      return;
    }
    const latestRow = viewRows.value.find((item) => item.id === row.id) ?? row;
    playerStore.addToNextPlay(buildQishuiSong(latestRow, audio));
    message.success(`已将《${row.name}》添加到下一首播放`);
  } catch (error) {
    console.error('[QishuiLibrary] play next failed:', error);
    message.error('添加下一首播放失败，请稍后重试');
  }
};

const handleToggleFavorite = (row: QishuiRow) => {
  const favorited = qishuiFavorites.toggle(toTrack(row));
  message.success(favorited ? `已收藏《${row.name}》` : `已取消收藏《${row.name}》`);
};

const handleToggleLike = (row: QishuiRow) => {
  const liked = qishuiLikes.toggle(toTrack(row));
  message.success(liked ? `已喜欢《${row.name}》` : `已取消喜欢《${row.name}》`);
};

const handleDownload = async (row: QishuiRow) => {
  try {
    const audio = await refreshAudio(row.id);
    if (!audio.ok || !audio.url) {
      message.warning(audio.error || '该曲目暂时无法下载');
      return;
    }
    const latestRow = viewRows.value.find((item) => item.id === row.id) ?? row;
    await downloadMusic(buildQishuiSong(latestRow, audio));
  } catch (error) {
    console.error('[QishuiLibrary] download failed:', error);
    message.error('下载失败，请稍后重试');
  }
};
</script>

<style scoped>
.qishui-page {
  position: relative;
}

.qishui-content {
  max-width: 1080px;
  margin: 0 auto;
}

/* ── Tabs ──────────────────────────────────────────── */
.qs-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.qs-tabs-spacer {
  flex: 1;
}
.qs-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background: #fff;
  color: #6b7280;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.qs-tab i {
  font-size: 15px;
}
.qs-tab em {
  font-style: normal;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 9999px;
  background: #f3f4f6;
  color: #6b7280;
}
.qs-tab:hover {
  border-color: #22c55e;
  color: #16a34a;
}
.qs-tab--on {
  border-color: #22c55e;
  background: #f0fdf4;
  color: #15803d;
}
.qs-tab--on em {
  background: #dcfce7;
  color: #15803d;
}
.dark .qs-tab {
  border-color: #374151;
  background: transparent;
  color: #9ca3af;
}
.dark .qs-tab em {
  background: #1f2937;
  color: #9ca3af;
}
.dark .qs-tab:hover {
  border-color: #22c55e;
  color: #4ade80;
}
.dark .qs-tab--on {
  border-color: #22c55e;
  background: rgba(34, 197, 94, 0.14);
  color: #4ade80;
}
.dark .qs-tab--on em {
  background: rgba(34, 197, 94, 0.18);
  color: #4ade80;
}

/* ── Play all ──────────────────────────────────────── */
.play-all-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 18px;
  border: none;
  border-radius: 9999px;
  background: #22c55e;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(34, 197, 94, 0.22);
  transition:
    background 0.15s,
    transform 0.1s,
    opacity 0.15s;
}
.play-all-btn:hover:not(:disabled) {
  background: #16a34a;
  transform: translateY(-1px);
}
.play-all-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

/* ── List ──────────────────────────────────────────── */
.qs-list {
  border-radius: 22px;
  border: 1px solid #f3f4f6;
  background: #fff;
  overflow: hidden;
}
.dark .qs-list {
  border-color: #1f2937;
  background: #0a0a0a;
}

/* ── States ────────────────────────────────────────── */
.qs-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 72px 0;
  color: #9ca3af;
}
.qs-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  padding: 7px 16px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #374151;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s;
}
.qs-retry-btn:hover {
  border-color: #22c55e;
  color: #16a34a;
}
.dark .qs-retry-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
</style>
