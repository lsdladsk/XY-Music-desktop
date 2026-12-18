<template>
  <div class="guess-page h-full w-full bg-white transition-colors duration-500 dark:bg-black">
    <n-scrollbar class="h-full">
      <div class="guess-content page-padding w-full pb-32 pt-6">
        <!-- Header -->
        <div class="mb-8 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <h1
              class="mb-2 text-3xl font-bold tracking-tight text-neutral-900 dark:text-white md:text-4xl"
            >
              {{ t('comp.guessYouLike.title') }}
            </h1>
            <p class="text-neutral-500 dark:text-neutral-400">
              {{ t('comp.guessYouLike.desc') }}
            </p>
          </div>
          <button
            v-if="hasHistory"
            class="flex w-fit items-center gap-1.5 rounded-full bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
            :disabled="loading"
            @click="generate"
          >
            <i class="ri-refresh-line text-base" :class="{ 'animate-spin': loading }" />
            <span>{{ t('comp.guessYouLike.refresh') }}</span>
          </button>
        </div>

        <!-- Loading Skeleton -->
        <div v-if="loading" class="space-y-2">
          <div v-for="i in 8" :key="i" class="flex animate-pulse items-center gap-4 rounded-xl p-2">
            <div class="h-12 w-12 rounded-xl bg-gray-200 dark:bg-neutral-800"></div>
            <div class="flex-1 space-y-2">
              <div class="h-4 w-1/3 rounded bg-gray-200 dark:bg-neutral-800"></div>
              <div class="h-3 w-1/4 rounded bg-gray-200 dark:bg-neutral-800"></div>
            </div>
          </div>
        </div>

        <!-- Error State -->
        <div
          v-else-if="loadFailed"
          class="flex flex-col items-center justify-center py-20 text-neutral-400"
        >
          <i class="ri-error-warning-line mb-4 text-5xl opacity-30" />
          <p class="mb-4 text-sm">{{ t('comp.guessYouLike.loadFailed') }}</p>
          <n-button size="small" @click="generate">
            {{ t('comp.guessYouLike.retry') }}
          </n-button>
        </div>

        <!-- Empty History State -->
        <div
          v-else-if="!hasHistory"
          class="flex flex-col items-center justify-center py-20 text-neutral-400"
        >
          <i class="ri-sparkling-line mb-4 text-5xl opacity-30" />
          <p class="mb-2 text-base font-medium text-neutral-600 dark:text-neutral-300">
            {{ t('comp.guessYouLike.emptyTitle') }}
          </p>
          <p class="mb-5 text-sm">{{ t('comp.guessYouLike.emptyDesc') }}</p>
          <n-button size="small" type="primary" @click="router.push('/')">
            {{ t('comp.guessYouLike.goHome') }}
          </n-button>
        </div>

        <!-- Empty Result State -->
        <div
          v-else-if="recommendSongs.length === 0"
          class="flex flex-col items-center justify-center py-20 text-neutral-400"
        >
          <i class="ri-search-line mb-4 text-5xl opacity-30" />
          <p class="mb-4 text-sm">{{ t('comp.guessYouLike.noResult') }}</p>
          <n-button size="small" @click="generate">
            {{ t('comp.guessYouLike.refresh') }}
          </n-button>
        </div>

        <!-- Song List -->
        <div v-else class="space-y-1">
          <song-item
            v-for="song in recommendSongs"
            :key="song.id"
            :item="song"
            :favorite="false"
            class="rounded-xl transition-colors hover:bg-gray-100 dark:hover:bg-neutral-800"
            @play="handlePlay(song)"
          />
          <div class="py-8 text-center text-sm text-gray-400 dark:text-gray-500">
            {{ t('common.noMore') }}
          </div>
        </div>
      </div>
    </n-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { getArtistTopSongs, getSimilarSongs } from '@/api/recommend';
import SongItem from '@/components/common/SongItem.vue';
import { usePlayerStore } from '@/store';
import { usePlayHistoryStore } from '@/store/modules/playHistory';
import type { SongResult } from '@/types/music';

defineOptions({
  name: 'GuessYouLike'
});

const { t } = useI18n();
const router = useRouter();
const playerStore = usePlayerStore();
const playHistoryStore = usePlayHistoryStore();

// 种子上限：最近听过的若干首
const MAX_SEEDS = 10;
// 最终展示上限
const MAX_RESULTS = 60;

const recommendSongs = ref<SongResult[]>([]);
const loading = ref(false);
const loadFailed = ref(false);
const hasHistory = ref(true);

/** 可参与推荐的本地历史歌曲（排除播客与本地文件） */
const getSeedHistory = () => {
  const history = (playHistoryStore.musicHistory || []) as Array<any>;
  return history
    .filter((item) => {
      if (!item || item.isPodcast) return false;
      if (String(item.playMusicUrl || '').startsWith('local://')) return false;
      const id = Number(item.id);
      return Number.isFinite(id) && id > 0;
    })
    .slice(0, MAX_SEEDS);
};

/** 兼容新旧两种歌曲字段结构，统一成 SongResult */
const normalizeSong = (raw: any): SongResult | null => {
  if (!raw || raw.id === undefined || raw.id === null) return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const ar = raw.ar ?? raw.artists ?? [];
  const al = raw.al ?? raw.album ?? {};
  return {
    ...raw,
    id,
    name: raw.name || '',
    picUrl: raw.picUrl || al?.picUrl || '',
    ar,
    al,
    dt: raw.dt ?? raw.duration ?? 0,
    source: 'netease'
  } as SongResult;
};

const generate = async () => {
  const seeds = getSeedHistory();
  hasHistory.value = seeds.length > 0;
  if (seeds.length === 0) {
    recommendSongs.value = [];
    return;
  }

  loading.value = true;
  loadFailed.value = false;
  try {
    const candidates = new Map<number, SongResult>();
    const scores = new Map<number, number>();

    const addCandidate = (raw: any, score: number) => {
      const song = normalizeSong(raw);
      if (!song) return;
      const id = song.id as number;
      if (!candidates.has(id)) candidates.set(id, song);
      scores.set(id, (scores.get(id) || 0) + score);
    };

    const tasks: Promise<void>[] = [];

    // 1. 根据最近听过的歌曲找相似歌曲
    seeds.forEach((seed) => {
      tasks.push(
        (async () => {
          try {
            const { data } = await getSimilarSongs(seed.id, 15);
            (data?.songs || []).forEach((song: any) => addCandidate(song, 1));
          } catch {
            // 单首失败不影响整体推荐
          }
        })()
      );
    });

    // 2. 用排名靠前的几位歌手的热门歌曲补充候选
    seeds.slice(0, 3).forEach((seed) => {
      const artistId = seed.ar?.[0]?.id;
      if (!artistId) return;
      tasks.push(
        (async () => {
          try {
            const { data } = await getArtistTopSongs(artistId);
            (data?.songs || []).slice(0, 10).forEach((song: any) => addCandidate(song, 0.5));
          } catch {
            // ignore
          }
        })()
      );
    });

    await Promise.all(tasks);

    const historyIds = new Set(
      (playHistoryStore.musicHistory || []).map((item) => Number(item.id))
    );

    recommendSongs.value = Array.from(candidates.values())
      .filter((song) => !historyIds.has(song.id as number))
      .sort((a, b) => {
        const scoreDiff = (scores.get(b.id as number) || 0) - (scores.get(a.id as number) || 0);
        if (scoreDiff !== 0) return scoreDiff;
        // 同等权重下优先非 VIP 试听受限歌曲
        const feeA = (a as any).fee === 1 ? 1 : 0;
        const feeB = (b as any).fee === 1 ? 1 : 0;
        return feeA - feeB;
      })
      .slice(0, MAX_RESULTS);
  } catch (error) {
    console.error('Failed to generate recommendations:', error);
    loadFailed.value = true;
    recommendSongs.value = [];
  } finally {
    loading.value = false;
  }
};

const handlePlay = (song: SongResult) => {
  playerStore.prepareSongPlayback(song, recommendSongs.value);
};

onMounted(() => {
  generate();
});
</script>

<style lang="scss" scoped>
.guess-page {
  position: relative;
}
</style>
