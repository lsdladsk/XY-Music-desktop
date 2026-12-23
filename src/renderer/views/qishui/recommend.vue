<template>
  <div class="qishui-page h-full w-full bg-white dark:bg-black transition-colors duration-500">
    <n-scrollbar class="h-full">
      <div class="qishui-content pb-32">
        <section class="page-padding-x pt-1 pb-5">
          <div class="qs-kicker">汽水推荐</div>
          <div class="flex flex-wrap items-end justify-between gap-3">
            <h1 ref="titleElRef" class="qs-title">推荐歌单</h1>
            <button class="qs-ghost-btn" :disabled="loading" @click="refresh">
              <n-spin v-if="loading" :size="14" />
              <i v-else class="ri-refresh-line" />
              <span>换一批</span>
            </button>
          </div>
        </section>

        <section class="page-padding-x">
          <!-- 首次加载骨架 -->
          <div v-if="loading && !playlists.length" class="qs-pl-grid">
            <div v-for="i in 10" :key="i" class="min-w-0">
              <div class="skeleton-shimmer aspect-square rounded-2xl" />
              <div class="skeleton-shimmer mt-2 h-3 w-4/5 rounded-md" />
              <div class="skeleton-shimmer mt-1.5 h-3 w-1/2 rounded-md" />
            </div>
          </div>

          <!-- 错误 -->
          <div v-else-if="errorMsg && !playlists.length" class="qs-state">
            <i class="ri-error-warning-line text-4xl opacity-40" />
            <p class="text-sm text-neutral-600 dark:text-neutral-300">{{ errorMsg }}</p>
            <button class="qs-retry-btn" @click="refresh">
              <i class="ri-refresh-line" /> 重试
            </button>
          </div>

          <!-- 空 -->
          <div v-else-if="!playlists.length" class="qs-state">
            <i class="ri-playlist-fill text-4xl opacity-30" />
            <p class="text-sm text-neutral-500 dark:text-neutral-400">
              暂时没有推荐歌单，点右上角换一批试试
            </p>
          </div>

          <!-- 歌单网格 -->
          <div v-else class="qs-pl-grid" :class="{ 'qs-pl-grid--busy': loading }">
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
        </section>
      </div>
    </n-scrollbar>
  </div>
</template>

<script lang="ts" setup>
import { createDiscreteApi, NScrollbar, NSpin } from 'naive-ui';
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import type { QishuiTrialPlaylist } from '@/api/qishui';
import { fetchQishuiRecommendPlaylists } from '@/api/qishui';
import { useScrollTitle } from '@/hooks/useScrollTitle';

import QishuiPlaylistCard from './components/QishuiPlaylistCard.vue';

defineOptions({
  name: 'QishuiRecommend'
});

const { message } = createDiscreteApi(['message']);
const router = useRouter();

const titleElRef = ref<HTMLElement | null>(null);
useScrollTitle('推荐歌单', titleElRef);

const playlists = ref<QishuiTrialPlaylist[]>([]);
const loading = ref(false);
const errorMsg = ref('');
let offset = 0;
let requestSeq = 0;

const loadPlaylists = async (nextOffset: number) => {
  const seq = ++requestSeq;
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await fetchQishuiRecommendPlaylists(nextOffset, 10);
    if (seq !== requestSeq) return;
    if (!res.ok) {
      errorMsg.value = res.error || '获取推荐歌单失败';
      if (playlists.value.length) message.warning(errorMsg.value);
      return;
    }
    if (!res.items.length && nextOffset > 0) {
      // 翻到底后回到开头重新取
      await loadPlaylists(0);
      return;
    }
    playlists.value = res.items;
    offset = res.hasMore ? nextOffset + res.items.length : 0;
  } catch (error) {
    console.error('[Qishui] load recommend playlists failed:', error);
    if (seq === requestSeq) {
      errorMsg.value = '获取推荐歌单失败，请稍后重试';
      if (playlists.value.length) message.warning(errorMsg.value);
    }
  } finally {
    if (seq === requestSeq) loading.value = false;
  }
};

const refresh = () => {
  if (loading.value) return;
  void loadPlaylists(offset);
};

const playlistSubtitle = (playlist: QishuiTrialPlaylist) => {
  const parts: string[] = [];
  if (playlist.trackCount > 0) parts.push(`${playlist.trackCount} 首`);
  if (playlist.ownerName) parts.push(playlist.ownerName);
  return parts.join(' · ') || playlist.desc;
};

const openPlaylist = (playlist: QishuiTrialPlaylist) => {
  void router.push({
    name: 'qishui-playlist',
    params: { id: playlist.id },
    query: playlist.ownerId ? { owner: playlist.ownerId } : {}
  });
};

onMounted(() => void loadPlaylists(0));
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

.qs-pl-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 18px 16px;
  transition: opacity 0.15s;
}
.qs-pl-grid--busy {
  opacity: 0.55;
  pointer-events: none;
}
@media (max-width: 1200px) {
  .qs-pl-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .qs-pl-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .qs-pl-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 12px;
  }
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
