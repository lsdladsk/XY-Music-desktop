<template>
  <div class="qishui-page h-full w-full bg-white dark:bg-black transition-colors duration-500">
    <n-scrollbar class="h-full">
      <div class="qishui-content pb-32">
        <section class="page-padding-x pt-1 pb-5">
          <div class="qs-head">
            <div class="qs-cover">
              <img
                v-if="playlist?.coverUrl && !coverFailed"
                :src="playlist.coverUrl"
                :alt="playlist.title"
                @error="coverFailed = true"
              />
              <i v-else class="ri-playlist-fill" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="qs-kicker">汽水歌单</div>
              <h1 ref="titleElRef" class="qs-title">{{ playlist?.title || '歌单详情' }}</h1>
              <p v-if="playlist?.desc" class="qs-desc">{{ playlist.desc }}</p>
              <div class="qs-meta">
                <span>{{ rows.length || playlist?.trackCount || 0 }} 首</span>
                <span v-if="playlist?.ownerName">{{ playlist.ownerName }}</span>
              </div>
              <div class="mt-4 flex flex-wrap items-center gap-2">
                <button
                  class="play-all-btn"
                  :disabled="playingAllLoading || loading || !rows.length"
                  @click="handlePlayAll"
                >
                  <n-spin v-if="playingAllLoading" :size="14" />
                  <i v-else class="ri-play-circle-line text-lg" />
                  <span>{{ playingAllLoading ? '准备播放列表' : '播放全部' }}</span>
                </button>
                <button class="qs-ghost-btn" :disabled="loading" @click="load">
                  <i class="ri-refresh-line" />
                  <span>刷新</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="page-padding-x">
          <div v-if="loading" class="qs-list">
            <div v-for="i in 8" :key="i" class="qs-row-skeleton">
              <div class="qs-idx">--</div>
              <div class="skeleton-shimmer qs-skeleton-cover" />
              <div class="min-w-0 flex-1 space-y-2">
                <div class="skeleton-shimmer h-3.5 w-2/5 rounded-md" />
                <div class="skeleton-shimmer h-3 w-1/5 rounded-md" />
              </div>
            </div>
          </div>

          <div v-else-if="errorMsg" class="qs-state">
            <i class="ri-error-warning-line text-4xl opacity-40" />
            <p class="text-sm text-neutral-600 dark:text-neutral-300">{{ errorMsg }}</p>
            <button class="qs-retry-btn" @click="load"><i class="ri-refresh-line" /> 重试</button>
          </div>

          <div v-else-if="!rows.length" class="qs-state">
            <i class="ri-playlist-fill text-4xl opacity-30" />
            <p class="text-sm text-neutral-500 dark:text-neutral-400">
              这个歌单暂时没有可播放的曲目
            </p>
          </div>

          <template v-else>
            <div class="qs-list">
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

            <div v-if="hasMore" class="qs-more">
              <button class="qs-more-btn" :disabled="loadingMore" @click="loadMore">
                <n-spin v-if="loadingMore" :size="14" />
                <i v-else class="ri-arrow-down-s-line" />
                <span>{{ loadingMore ? '加载中' : '加载更多' }}</span>
              </button>
            </div>
          </template>
        </section>
      </div>
    </n-scrollbar>
    <play-bottom />
    <qishui-track-detail-drawer v-model:show="detailVisible" :track="detailTrack" />
  </div>
</template>

<script lang="ts" setup>
import { NScrollbar, NSpin } from 'naive-ui';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import type { QishuiRow, QishuiTrialPlaylist } from '@/api/qishui';
import { fetchQishuiPlaylistTracks } from '@/api/qishui';
import PlayBottom from '@/components/common/PlayBottom.vue';
import { useScrollTitle } from '@/hooks/useScrollTitle';
import { usePlayerStore } from '@/store/modules/player';

import QishuiSongRow from './components/QishuiSongRow.vue';
import QishuiTrackDetailDrawer from './components/QishuiTrackDetailDrawer.vue';
import { useQishuiPlayer } from './useQishuiPlayer';

defineOptions({
  name: 'QishuiPlaylist'
});

const route = useRoute();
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
  appendRows,
  handlePlay,
  handlePlayAll,
  handlePlayNext,
  handleToggleFavorite,
  handleToggleLike,
  handleDownload
} = useQishuiPlayer();

const playlistId = computed(() => String(route.params.id ?? ''));
const ownerId = computed(() => String(route.query.owner ?? ''));

const playlist = ref<QishuiTrialPlaylist | null>(null);
const loading = ref(false);
const loadingMore = ref(false);
const errorMsg = ref('');
const hasMore = ref(false);
const nextCursor = ref('');
const coverFailed = ref(false);
const titleElRef = ref<HTMLElement | null>(null);
useScrollTitle(
  computed(() => playlist.value?.title || '歌单详情'),
  titleElRef
);

let loadSeq = 0;

const load = async () => {
  const id = playlistId.value;
  if (!id) return;
  const seq = ++loadSeq;
  loading.value = true;
  errorMsg.value = '';
  coverFailed.value = false;
  hasMore.value = false;
  nextCursor.value = '';
  try {
    const res = await fetchQishuiPlaylistTracks(id, ownerId.value, '');
    if (seq !== loadSeq) return;
    if (!res.ok) {
      errorMsg.value = res.error || '加载歌单失败';
      playlist.value = null;
      setRows([]);
      return;
    }
    playlist.value = res.playlist ?? null;
    setRows(res.items);
    hasMore.value = res.hasMore;
    nextCursor.value = res.nextCursor || '';
  } catch (error) {
    console.error('[Qishui] load playlist failed:', error);
    if (seq === loadSeq) errorMsg.value = '加载歌单失败，请稍后重试';
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
};

const loadMore = async () => {
  if (loadingMore.value || loading.value || !hasMore.value) return;
  const seq = loadSeq;
  loadingMore.value = true;
  try {
    const res = await fetchQishuiPlaylistTracks(playlistId.value, ownerId.value, nextCursor.value);
    if (seq !== loadSeq) return;
    if (!res.ok) {
      errorMsg.value = '';
      hasMore.value = false;
      return;
    }
    appendRows(res.items);
    hasMore.value = res.hasMore;
    nextCursor.value = res.nextCursor || '';
  } catch (error) {
    console.error('[Qishui] load more playlist failed:', error);
  } finally {
    if (seq === loadSeq) loadingMore.value = false;
  }
};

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

onMounted(() => void load());

// keepAlive 下同一页面实例切换歌单时重新加载
watch(
  () => playlistId.value,
  (next, prev) => {
    if (next && next !== prev && route.name === 'qishui-playlist') void load();
  }
);
</script>

<style scoped>
.qishui-page {
  position: relative;
}
.qishui-content {
  max-width: 1080px;
  margin: 0 auto;
}

.qs-head {
  display: flex;
  align-items: flex-start;
  gap: 20px;
}
@media (max-width: 640px) {
  .qs-head {
    gap: 12px;
  }
}
.qs-cover {
  width: 148px;
  height: 148px;
  border-radius: 22px;
  overflow: hidden;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-size: 42px;
  flex-shrink: 0;
}
.qs-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.dark .qs-cover {
  background: #1f2937;
}
@media (max-width: 640px) {
  .qs-cover {
    width: 96px;
    height: 96px;
    border-radius: 16px;
    font-size: 28px;
  }
}
.qs-kicker {
  font-size: 11.5px;
  font-weight: 600;
  color: #16a34a;
  letter-spacing: 0.04em;
}
.dark .qs-kicker {
  color: #4ade80;
}
.qs-title {
  margin-top: 4px;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #111827;
  line-height: 1.3;
}
.dark .qs-title {
  color: #fff;
}
.qs-desc {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.6;
  color: #6b7280;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dark .qs-desc {
  color: #9ca3af;
}
.qs-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: #9ca3af;
}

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
}
.qs-ghost-btn:hover:not(:disabled) {
  border-color: #22c55e;
  color: #16a34a;
}
.dark .qs-ghost-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}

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

.qs-more {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
.qs-more-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 26px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #374151;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.qs-more-btn:hover:not(:disabled) {
  border-color: #22c55e;
  color: #16a34a;
}
.qs-more-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
.dark .qs-more-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
</style>
