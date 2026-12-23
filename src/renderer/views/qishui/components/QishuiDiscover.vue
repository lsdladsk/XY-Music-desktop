<template>
  <div class="flex flex-col gap-10">
    <!-- ===== 推荐歌曲 ===== -->
    <section>
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="qs-h2">推荐歌曲</h2>
        </div>
        <button class="qs-ghost-btn" :disabled="feedLoading" @click="refreshFeed">
          <n-spin v-if="feedLoading" :size="14" />
          <i v-else class="ri-refresh-line" />
          <span>换一批</span>
        </button>
      </div>

      <div class="qs-scenes" :class="{ 'qs-scenes--expanded': modesExpanded }">
        <button
          class="qs-scene-chip"
          :class="{ 'qs-scene-chip--on': activeScene === '' }"
          @click="selectScene('')"
        >
          默认推荐
        </button>
        <button
          v-for="mode in visibleModes"
          :key="mode.id"
          class="qs-scene-chip"
          :class="{ 'qs-scene-chip--on': activeScene === mode.id }"
          :title="`${mode.group} · ${mode.name}`"
          @click="selectScene(mode.id)"
        >
          {{ mode.name }}
        </button>
      </div>
      <button
        v-if="modes.length > SCENE_PREVIEW_LIMIT"
        class="qs-scene-toggle"
        @click="modesExpanded = !modesExpanded"
      >
        <i :class="modesExpanded ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'" />
        {{ modesExpanded ? '收起场景' : `全部 ${modes.length} 个场景` }}
      </button>

      <div v-if="feedLoading && !rows.length" class="qs-list">
        <div v-for="i in 6" :key="i" class="qs-row-skeleton">
          <div class="qs-idx">--</div>
          <div class="skeleton-shimmer qs-cover" />
          <div class="min-w-0 flex-1 space-y-2">
            <div class="skeleton-shimmer h-3.5 w-2/5 rounded-md" />
            <div class="skeleton-shimmer h-3 w-1/5 rounded-md" />
          </div>
        </div>
      </div>
      <div v-else-if="feedError" class="qs-state">
        <i class="ri-error-warning-line text-4xl opacity-40" />
        <p class="text-sm text-neutral-600 dark:text-neutral-300">{{ feedError }}</p>
        <button class="qs-retry-btn" @click="refreshFeed">
          <i class="ri-refresh-line" /> 重试
        </button>
      </div>
      <div v-else-if="rows.length" class="qs-list">
        <qishui-song-row
          v-for="(row, index) in rows"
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
          @detail="openDetail(row)"
          @artist="goArtist"
        />
      </div>
      <div v-else class="qs-state">
        <i class="ri-inbox-line text-4xl opacity-30" />
        <p class="text-sm text-neutral-500 dark:text-neutral-400">
          这个场景暂时没有返回歌曲，换个场景试试
        </p>
      </div>
    </section>

    <!-- ===== 推荐歌单 ===== -->
    <section>
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="qs-h2">推荐歌单</h2>
          <p class="qs-sub">来自汽水发现页，点开即可播放歌单曲目</p>
        </div>
        <button class="qs-ghost-btn" :disabled="playlistsLoading" @click="refreshPlaylists">
          <n-spin v-if="playlistsLoading" :size="14" />
          <i v-else class="ri-refresh-line" />
          <span>换一批</span>
        </button>
      </div>
      <div v-if="playlistsLoading && !playlists.length" class="qs-grid">
        <div v-for="i in 5" :key="i" class="qs-card-skeleton">
          <div class="skeleton-shimmer aspect-square rounded-2xl" />
          <div class="skeleton-shimmer mt-2 h-3 w-4/5 rounded-md" />
        </div>
      </div>
      <div v-else-if="playlists.length" class="qs-grid">
        <qishui-playlist-card
          v-for="playlist in playlists"
          :key="playlist.id"
          :title="playlist.title"
          :cover-url="playlist.coverUrl"
          :subtitle="playlistSubtitle(playlist)"
          badge="歌单"
          @select="openPlaylist(playlist)"
        />
      </div>
      <div v-else class="qs-state qs-state--sm">
        <p class="text-sm text-neutral-500 dark:text-neutral-400">
          {{ playlistsError || '暂时没有推荐歌单' }}
        </p>
      </div>
    </section>

    <!-- ===== 电台 ===== -->
    <section>
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="qs-h2">电台</h2>
          <p class="qs-sub">按心情和场景划分的电台，每次进入都是一批新歌</p>
        </div>
      </div>
      <div v-if="radiosLoading && !radios.length" class="qs-grid">
        <div v-for="i in 5" :key="i" class="qs-card-skeleton">
          <div class="skeleton-shimmer aspect-square rounded-2xl" />
          <div class="skeleton-shimmer mt-2 h-3 w-4/5 rounded-md" />
        </div>
      </div>
      <div v-else-if="radios.length" class="qs-grid">
        <qishui-playlist-card
          v-for="radio in radios"
          :key="radio.id"
          :title="radio.title"
          :cover-url="radio.coverUrl"
          :subtitle="radio.desc"
          badge="电台"
          icon="ri-radio-2-line"
          @select="openRadio(radio)"
        />
      </div>
      <div v-else class="qs-state qs-state--sm">
        <p class="text-sm text-neutral-500 dark:text-neutral-400">
          {{ radiosError || '暂时没有电台' }}
        </p>
      </div>
    </section>

    <qishui-track-detail-drawer v-model:show="detailVisible" :track="detailTrack" />
  </div>
</template>

<script lang="ts" setup>
import { NSpin } from 'naive-ui';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import type {
  QishuiRow,
  QishuiTrialFeedMode,
  QishuiTrialPlaylist,
  QishuiTrialRadio
} from '@/api/qishui';
import {
  fetchQishuiFeed,
  fetchQishuiFeedModes,
  fetchQishuiRadios,
  fetchQishuiRecommendPlaylists
} from '@/api/qishui';
import { usePlayerStore } from '@/store/modules/player';

import { useQishuiPlayer } from '../useQishuiPlayer';
import QishuiPlaylistCard from './QishuiPlaylistCard.vue';
import QishuiSongRow from './QishuiSongRow.vue';
import QishuiTrackDetailDrawer from './QishuiTrackDetailDrawer.vue';

defineOptions({
  name: 'QishuiDiscover'
});

const SCENE_PREVIEW_LIMIT = 14;

const router = useRouter();
const playerStore = usePlayerStore();
const {
  rows,
  loadingId,
  qishuiFavorites,
  qishuiLikes,
  isCurrentSong,
  setRows,
  handlePlay,
  handlePlayNext,
  handleToggleFavorite,
  handleToggleLike,
  handleDownload
} = useQishuiPlayer();

// ==================== 推荐歌曲 ====================

const modes = ref<QishuiTrialFeedMode[]>([]);
const modesExpanded = ref(false);
const activeScene = ref('');
const feedLoading = ref(false);
const feedError = ref('');
let feedSeq = 0;

const visibleModes = computed(() =>
  modesExpanded.value ? modes.value : modes.value.slice(0, SCENE_PREVIEW_LIMIT)
);

const loadFeed = async () => {
  const seq = ++feedSeq;
  feedLoading.value = true;
  feedError.value = '';
  try {
    const res = await fetchQishuiFeed(activeScene.value || undefined);
    if (seq !== feedSeq) return;
    if (!res.ok) {
      feedError.value = res.error || '获取推荐歌曲失败';
      return;
    }
    setRows(res.items);
  } catch (error) {
    console.error('[Qishui] load feed failed:', error);
    if (seq === feedSeq) feedError.value = '获取推荐歌曲失败，请稍后重试';
  } finally {
    if (seq === feedSeq) feedLoading.value = false;
  }
};

const refreshFeed = () => void loadFeed();

const selectScene = (sceneId: string) => {
  if (activeScene.value === sceneId || feedLoading.value) return;
  activeScene.value = sceneId;
  void loadFeed();
};

const loadModes = async () => {
  const res = await fetchQishuiFeedModes();
  if (res.ok) modes.value = res.items;
};

// ==================== 推荐歌单 ====================

const playlists = ref<QishuiTrialPlaylist[]>([]);
const playlistsLoading = ref(false);
const playlistsError = ref('');
let playlistOffset = 0;
let playlistsSeq = 0;

const loadPlaylists = async (offset: number) => {
  const seq = ++playlistsSeq;
  playlistsLoading.value = true;
  playlistsError.value = '';
  try {
    const res = await fetchQishuiRecommendPlaylists(offset, 10);
    if (seq !== playlistsSeq) return;
    if (!res.ok) {
      playlistsError.value = res.error || '获取推荐歌单失败';
      return;
    }
    if (!res.items.length && offset > 0) {
      // 翻到底后回到开头重新取
      playlistOffset = 0;
      await loadPlaylists(0);
      return;
    }
    playlists.value = res.items;
    playlistOffset = offset + res.items.length;
    if (!res.hasMore) playlistOffset = 0;
  } catch (error) {
    console.error('[Qishui] load playlists failed:', error);
    if (seq === playlistsSeq) playlistsError.value = '获取推荐歌单失败，请稍后重试';
  } finally {
    if (seq === playlistsSeq) playlistsLoading.value = false;
  }
};

const refreshPlaylists = () => {
  if (playlistsLoading.value) return;
  void loadPlaylists(playlistOffset);
};

const playlistSubtitle = (playlist: QishuiTrialPlaylist) => {
  const parts: string[] = [];
  if (playlist.trackCount > 0) parts.push(`${playlist.trackCount} 首`);
  if (playlist.ownerName) parts.push(playlist.ownerName);
  return parts.join(' · ') || playlist.desc;
};

// ==================== 电台 ====================

const radios = ref<QishuiTrialRadio[]>([]);
const radiosLoading = ref(false);
const radiosError = ref('');

const loadRadios = async () => {
  radiosLoading.value = true;
  radiosError.value = '';
  try {
    const res = await fetchQishuiRadios();
    if (!res.ok) {
      radiosError.value = res.error || '获取电台失败';
      return;
    }
    radios.value = res.items;
  } catch (error) {
    console.error('[Qishui] load radios failed:', error);
    radiosError.value = '获取电台失败，请稍后重试';
  } finally {
    radiosLoading.value = false;
  }
};

// ==================== 详情抽屉 / 跳转 ====================

const detailVisible = ref(false);
const detailTrack = ref<QishuiRow | null>(null);

const openDetail = (row: QishuiRow) => {
  detailTrack.value = row;
  detailVisible.value = true;
};

const goArtist = (artist: { id: string }) => {
  if (!/^\d{5,30}$/.test(String(artist.id ?? ''))) return;
  void router.push({ name: 'qishui-artist', params: { id: artist.id } });
};
const openPlaylist = (playlist: QishuiTrialPlaylist) => {
  void router.push({
    name: 'qishui-playlist',
    params: { id: playlist.id },
    query: playlist.ownerId ? { owner: playlist.ownerId } : {}
  });
};
const openRadio = (radio: QishuiTrialRadio) => {
  void router.push({
    name: 'qishui-radio',
    params: { id: radio.id },
    query: { title: radio.title, desc: radio.desc }
  });
};

onMounted(() => {
  void loadModes();
  void loadFeed();
  void loadPlaylists(0);
  void loadRadios();
});
</script>

<style scoped>
.qs-h2 {
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #111827;
}
.dark .qs-h2 {
  color: #f9fafb;
}
.qs-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #9ca3af;
}

/* ── 场景 chips ─────────────────────────────────────── */
.qs-scenes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}
.qs-scenes:not(.qs-scenes--expanded) {
  max-height: 74px;
  overflow: hidden;
}
.qs-scene-chip {
  padding: 6px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background: #fff;
  color: #4b5563;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.qs-scene-chip:hover {
  border-color: #22c55e;
  color: #16a34a;
}
.qs-scene-chip--on {
  border-color: #22c55e;
  background: #22c55e;
  color: #fff;
}
.qs-scene-chip--on:hover {
  color: #fff;
}
.dark .qs-scene-chip {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
.dark .qs-scene-chip:hover {
  border-color: #22c55e;
  color: #4ade80;
}
.dark .qs-scene-chip--on {
  border-color: #22c55e;
  background: #22c55e;
  color: #fff;
}
.qs-scene-toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin: 4px 0 14px;
  padding: 0;
  border: none;
  background: transparent;
  color: #16a34a;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dark .qs-scene-toggle {
  color: #4ade80;
}

/* ── 按钮 ───────────────────────────────────────────── */
.qs-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background: #fff;
  color: #4b5563;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s;
}
.qs-ghost-btn:hover:not(:disabled) {
  border-color: #22c55e;
  color: #16a34a;
}
.qs-ghost-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
.dark .qs-ghost-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
.dark .qs-ghost-btn:hover:not(:disabled) {
  border-color: #22c55e;
  color: #4ade80;
}

/* ── 列表 / 骨架 ────────────────────────────────────── */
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

.qs-row-skeleton {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
}
.qs-row-skeleton + .qs-row-skeleton {
  border-top: 1px solid #f3f4f6;
}
.dark .qs-row-skeleton + .qs-row-skeleton {
  border-top-color: #1f2937;
}
.qs-idx {
  width: 24px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  color: #9ca3af;
}
.qs-cover {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  flex-shrink: 0;
}

/* ── 卡片网格 ───────────────────────────────────────── */
.qs-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 1200px) {
  .qs-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .qs-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .qs-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}
.qs-card-skeleton {
  min-width: 0;
}

/* ── 状态 ───────────────────────────────────────────── */
.qs-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 56px 0;
  color: #9ca3af;
}
.qs-state--sm {
  padding: 28px 0;
  border-radius: 20px;
  border: 1px dashed #e5e7eb;
}
.dark .qs-state--sm {
  border-color: #1f2937;
}
.qs-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 16px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #374151;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.dark .qs-retry-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
</style>
