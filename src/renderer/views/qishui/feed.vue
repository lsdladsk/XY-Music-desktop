<template>
  <div class="qishui-page h-full w-full bg-white dark:bg-black transition-colors duration-500">
    <n-scrollbar class="h-full">
      <div class="qishui-content pb-32">
        <section class="page-padding-x pt-1 pb-5">
          <div class="qs-kicker">汽水推荐</div>
          <div class="flex flex-wrap items-end justify-between gap-3">
            <h1 ref="titleElRef" class="qs-title">推荐歌曲</h1>
            <div class="flex flex-wrap items-center gap-2">
              <button
                class="play-all-btn"
                :disabled="playingAllLoading || loading || !rows.length"
                @click="handlePlayAll"
              >
                <n-spin v-if="playingAllLoading" :size="14" />
                <i v-else class="ri-play-circle-line text-lg" />
                <span>{{ playingAllLoading ? '准备播放列表' : '播放全部' }}</span>
              </button>
              <button class="qs-ghost-btn" :disabled="loading" @click="refreshFeed">
                <n-spin v-if="loading" :size="14" />
                <i v-else class="ri-refresh-line" />
                <span>换一批</span>
              </button>
            </div>
          </div>

          <!-- 场景 chips -->
          <div class="qs-scenes">
            <button
              class="qs-scene-chip"
              :class="{ 'qs-scene-chip--on': activeScene === SCENE_DEFAULT }"
              @click="selectScene(SCENE_DEFAULT)"
            >
              <n-spin v-if="loading && loadingKey === SCENE_DEFAULT" :size="12" />
              <span>默认推荐</span>
            </button>
            <button
              v-for="mode in modes"
              :key="mode.id"
              class="qs-scene-chip"
              :class="{ 'qs-scene-chip--on': activeScene === mode.id }"
              :title="mode.group ? `${mode.group} · ${mode.name}` : mode.name"
              @click="selectScene(mode.id)"
            >
              <n-spin v-if="loading && loadingKey === mode.id" :size="12" />
              <span>{{ mode.name }}</span>
            </button>
          </div>
        </section>

        <section class="page-padding-x">
          <!-- 首次加载骨架 -->
          <div v-if="loading && !rows.length" class="qs-list">
            <div v-for="i in 8" :key="i" class="qs-row-skeleton">
              <div class="qs-idx">--</div>
              <div class="skeleton-shimmer qs-skeleton-cover" />
              <div class="min-w-0 flex-1 space-y-2">
                <div class="skeleton-shimmer h-3.5 w-2/5 rounded-md" />
                <div class="skeleton-shimmer h-3 w-1/5 rounded-md" />
              </div>
            </div>
          </div>

          <!-- 错误 -->
          <div v-else-if="errorMsg && !rows.length" class="qs-state">
            <i class="ri-error-warning-line text-4xl opacity-40" />
            <p class="text-sm text-neutral-600 dark:text-neutral-300">{{ errorMsg }}</p>
            <button class="qs-retry-btn" @click="refreshFeed">
              <i class="ri-refresh-line" /> 重试
            </button>
          </div>

          <!-- 空 -->
          <div v-else-if="!rows.length" class="qs-state">
            <i class="ri-inbox-line text-4xl opacity-30" />
            <p class="text-sm text-neutral-500 dark:text-neutral-400">
              这个场景暂时没有返回歌曲，换个场景试试
            </p>
          </div>

          <!-- 列表 -->
          <div v-else class="qs-list" :class="{ 'qs-list--busy': loading }">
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
        </section>
      </div>
    </n-scrollbar>
    <play-bottom />
    <qishui-track-detail-drawer v-model:show="detailVisible" :track="detailTrack" />
  </div>
</template>

<script lang="ts" setup>
import { createDiscreteApi, NScrollbar, NSpin } from 'naive-ui';
import { onActivated, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import type { QishuiRow, QishuiTrialFeedMode } from '@/api/qishui';
import { fetchQishuiFeed, fetchQishuiFeedModes } from '@/api/qishui';
import PlayBottom from '@/components/common/PlayBottom.vue';
import { useScrollTitle } from '@/hooks/useScrollTitle';
import { usePlayerStore } from '@/store/modules/player';

import type { QishuiTrialTrack } from '../../../shared/qishuiTrial';
import QishuiSongRow from './components/QishuiSongRow.vue';
import QishuiTrackDetailDrawer from './components/QishuiTrackDetailDrawer.vue';
import { useQishuiPlayer } from './useQishuiPlayer';

defineOptions({
  name: 'QishuiFeed'
});

const SCENE_DEFAULT = '';
const PREFETCH_SCENES = 12;

const { message } = createDiscreteApi(['message']);
const router = useRouter();
const playerStore = usePlayerStore();
const {
  rows,
  loadingId,
  playingAllLoading,
  qishuiFavorites,
  qishuiLikes,
  isCurrentSong,
  setRows,
  handlePlay,
  handlePlayAll,
  handlePlayNext,
  handleToggleFavorite,
  handleToggleLike,
  handleDownload
} = useQishuiPlayer();

const titleElRef = ref<HTMLElement | null>(null);
useScrollTitle('推荐歌曲', titleElRef);

const modes = ref<QishuiTrialFeedMode[]>([]);
const activeScene = ref(SCENE_DEFAULT);
const loading = ref(false);
const loadingKey = ref('');
const errorMsg = ref('');

// 场景 → 曲目列表的会话内缓存：切回已看过的场景立即渲染，不再等网络
const feedCache = new Map<string, QishuiTrialTrack[]>();
let requestSeq = 0;

const selectScene = (sceneId: string) => {
  if (sceneId === activeScene.value && !errorMsg.value) return;
  void loadScene(sceneId);
};

const loadScene = async (sceneId: string, options: { force?: boolean } = {}) => {
  const force = options.force === true;
  if (!force && feedCache.has(sceneId)) {
    requestSeq++;
    activeScene.value = sceneId;
    errorMsg.value = '';
    loading.value = false;
    loadingKey.value = '';
    setRows(feedCache.get(sceneId) ?? []);
    return;
  }
  const seq = ++requestSeq;
  activeScene.value = sceneId;
  loading.value = true;
  loadingKey.value = sceneId;
  errorMsg.value = '';
  try {
    const res = await fetchQishuiFeed(sceneId || undefined);
    if (seq !== requestSeq) return;
    if (!res.ok) {
      errorMsg.value = res.error || '获取推荐歌曲失败';
      if (rows.value.length) message.warning(errorMsg.value);
      return;
    }
    feedCache.set(sceneId, res.items);
    setRows(res.items);
  } catch (error) {
    console.error('[Qishui] load feed failed:', error);
    if (seq === requestSeq) {
      errorMsg.value = '获取推荐歌曲失败，请稍后重试';
      if (rows.value.length) message.warning(errorMsg.value);
    }
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
      loadingKey.value = '';
    }
  }
};

const refreshFeed = () => {
  if (loading.value) return;
  void loadScene(activeScene.value, { force: true });
};

const loadModes = async () => {
  try {
    const res = await fetchQishuiFeedModes();
    if (!res.ok) return;
    modes.value = res.items;
    prefetchScenes();
  } catch (error) {
    console.error('[Qishui] load feed modes failed:', error);
  }
};

/** 后台低并发预取前几个场景，让常见场景点击时也能秒开 */
const prefetchScenes = () => {
  const queue = modes.value
    .map((mode) => mode.id)
    .filter((id) => id !== activeScene.value && !feedCache.has(id))
    .slice(0, PREFETCH_SCENES);
  if (!queue.length) return;
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift();
      if (!id) return;
      try {
        const res = await fetchQishuiFeed(id);
        if (res.ok && !feedCache.has(id)) feedCache.set(id, res.items);
      } catch {
        /* 预取失败不影响正常使用 */
      }
    }
  };
  void Promise.all([worker(), worker()]);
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

onMounted(() => {
  void loadModes();
  if (!rows.value.length) void loadScene(activeScene.value);
});

onActivated(() => {
  // keepAlive 返回时若还没有数据（例如首次挂载时网络失败）则补一次
  if (!rows.value.length && !loading.value) void loadScene(activeScene.value);
});
</script>

<style scoped>
.qishui-page {
  position: relative;
}
.qishui-content {
  max-width: 1080px;
  margin: 0 auto;
}
.qs-kicker {
  font-size: 11.5px;
  font-weight: 600;
  color: #16a34a;
  letter-spacing: 0.04em;
  margin-bottom: 4px;
}
.dark .qs-kicker {
  color: #4ade80;
}
.qs-title {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #111827;
  line-height: 1.3;
}
.dark .qs-title {
  color: #fff;
}

/* ── 场景 chips ─────────────────────────────────────── */
.qs-scenes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}
.qs-scene-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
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

/* ── 按钮 ───────────────────────────────────────────── */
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
    opacity 0.15s;
}
.play-all-btn:hover:not(:disabled) {
  background: #16a34a;
}
.play-all-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
.qs-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 14px;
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

/* ── 列表 ───────────────────────────────────────────── */
.qs-list {
  margin-top: 16px;
  border-radius: 22px;
  border: 1px solid #f3f4f6;
  background: #fff;
  overflow: hidden;
  transition: opacity 0.15s;
}
.qs-list--busy {
  opacity: 0.55;
  pointer-events: none;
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
.qs-skeleton-cover {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  flex-shrink: 0;
}

.qs-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 64px 0;
  color: #9ca3af;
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
