<template>
  <div class="guess-page h-full w-full bg-white transition-colors duration-500 dark:bg-black">
    <n-scrollbar class="h-full">
      <div class="guess-content page-padding w-full pb-32 pt-6">
        <!-- Header -->
        <div class="mb-4 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <h1
              class="mb-0 text-3xl font-bold tracking-tight text-neutral-900 dark:text-white md:text-4xl"
            >
              {{ t('comp.guessYouLike.title') }}
            </h1>
          </div>
          <div v-if="showControls" class="flex w-fit items-center gap-2">
            <!-- 模式切换：抽卡 / 列表 -->
            <div class="mode-switch">
              <button
                class="mode-btn"
                :class="{ 'mode-btn--on': viewMode === 'card' }"
                @click="switchMode('card')"
              >
                <i class="ri-stack-line" />
                <span>{{ t('comp.guessYouLike.viewCard') }}</span>
              </button>
              <button
                class="mode-btn"
                :class="{ 'mode-btn--on': viewMode === 'list' }"
                @click="switchMode('list')"
              >
                <i class="ri-list-check-2" />
                <span>{{ t('comp.guessYouLike.viewList') }}</span>
              </button>
            </div>
            <button
              class="flex w-fit items-center gap-1.5 rounded-full bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
              :disabled="loading"
              @click="nextBatch"
            >
              <i class="ri-refresh-line text-base" :class="{ 'animate-spin': loading }" />
              <span>{{ t('comp.guessYouLike.refresh') }}</span>
            </button>
          </div>
        </div>

        <!-- 说明：评分与收藏 / 历史无关 -->
        <p class="mb-3 flex items-center gap-1.5 text-xs text-neutral-400 dark:text-neutral-500">
          <i class="ri-information-line flex-shrink-0 text-sm leading-none" />
          <span>{{ t('comp.guessYouLike.hint') }}</span>
        </p>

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
          <n-button size="small" @click="nextBatch">
            {{ t('comp.guessYouLike.refresh') }}
          </n-button>
        </div>

        <!-- 列表模式 -->
        <div v-else-if="viewMode === 'list'" class="space-y-1">
          <div
            v-for="song in recommendSongs"
            :key="song.id"
            class="guess-row flex items-center gap-2 rounded-xl transition-colors hover:bg-gray-100 dark:hover:bg-neutral-800"
          >
            <song-item
              :item="song"
              :favorite="false"
              class="min-w-0 flex-1"
              @play="handlePlay(song)"
            >
              <template #operating-extra>
                <div class="guess-votes">
                  <button
                    class="guess-vote guess-favorite"
                    :class="{ 'guess-vote--fav': isFavorite(song) }"
                    :title="
                      isFavorite(song)
                        ? t('comp.guessYouLike.unfavorite')
                        : t('comp.guessYouLike.favorite')
                    "
                    :aria-label="
                      isFavorite(song)
                        ? t('comp.guessYouLike.unfavorite')
                        : t('comp.guessYouLike.favorite')
                    "
                    @click.stop="toggleFavorite(song, $event)"
                  >
                    <i class="iconfont icon-likefill" />
                  </button>
                  <button
                    class="guess-vote"
                    :class="{ 'guess-vote--like': getVerdict(song) === 'like' }"
                    :title="t('comp.guessYouLike.like')"
                    :aria-label="t('comp.guessYouLike.like')"
                    @click.stop="rate(song, 'like')"
                  >
                    <i
                      :class="getVerdict(song) === 'like' ? 'ri-thumb-up-fill' : 'ri-thumb-up-line'"
                    />
                  </button>
                  <button
                    class="guess-vote"
                    :class="{ 'guess-vote--dislike': getVerdict(song) === 'dislike' }"
                    :title="t('comp.guessYouLike.dislike')"
                    :aria-label="t('comp.guessYouLike.dislike')"
                    @click.stop="rate(song, 'dislike')"
                  >
                    <i
                      :class="
                        getVerdict(song) === 'dislike' ? 'ri-thumb-down-fill' : 'ri-thumb-down-line'
                      "
                    />
                  </button>
                </div>
              </template>
            </song-item>
          </div>
          <div class="py-8 text-center text-sm text-gray-400 dark:text-gray-500">
            {{ t('common.noMore') }}
          </div>
        </div>

        <!-- 抽卡模式 -->
        <div v-else class="flex flex-col items-center pb-10 pt-1">
          <transition name="card-swap" mode="out-in">
            <!-- 当前卡片 -->
            <div v-if="currentCard" :key="currentCard.id" class="guess-card">
              <div class="guess-cover">
                <img
                  :src="getImgUrl(currentCard.picUrl || currentCard.al?.picUrl, '512y512')"
                  :alt="currentCard.name"
                  crossorigin="anonymous"
                />
              </div>
              <div class="mt-3 min-w-0 w-full text-center">
                <h3 class="truncate text-lg font-bold text-neutral-900 dark:text-white">
                  {{ currentCard.name }}
                </h3>
                <p class="mt-0.5 truncate text-sm text-neutral-500 dark:text-neutral-400">
                  {{ artistNames(currentCard) }}
                </p>
                <p
                  v-if="currentReason"
                  class="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full bg-neutral-100 px-3 py-1 text-xs text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400"
                >
                  <i class="ri-sparkling-line flex-shrink-0" />
                  <span class="truncate">{{ currentReason }}</span>
                </p>
              </div>
              <div class="mt-4 flex w-full items-center justify-center gap-6">
                <button
                  class="card-action card-action--dislike"
                  :aria-label="t('comp.guessYouLike.dislike')"
                  @click="rateCard('dislike')"
                >
                  <span class="card-action-circle">
                    <i class="ri-thumb-down-line" />
                  </span>
                  <span>{{ t('comp.guessYouLike.dislike') }}</span>
                </button>
                <button
                  class="card-play"
                  :aria-label="t('comp.guessYouLike.play')"
                  :title="t('comp.guessYouLike.play')"
                  @click="toggleCardPlay"
                >
                  <i :class="isCardPlaying ? 'ri-pause-fill' : 'ri-play-fill ml-0.5'" />
                </button>
                <button
                  class="card-action card-action--like"
                  :aria-label="t('comp.guessYouLike.like')"
                  @click="rateCard('like')"
                >
                  <span class="card-action-circle">
                    <i class="ri-thumb-up-line" />
                  </span>
                  <span>{{ t('comp.guessYouLike.like') }}</span>
                </button>
              </div>
              <button class="card-skip" @click="skipCard">
                <i class="ri-shuffle-line" />
                <span>{{ t('comp.guessYouLike.nextOne') }}</span>
              </button>
            </div>

            <!-- 本批抽完 -->
            <div
              v-else
              key="done"
              class="flex flex-col items-center py-16 text-center text-neutral-400"
            >
              <i class="ri-stack-line mb-4 text-5xl opacity-30" />
              <p class="mb-2 text-base font-medium text-neutral-600 dark:text-neutral-300">
                {{ t('comp.guessYouLike.deckDone') }}
              </p>
              <p class="mb-5 text-sm">{{ t('comp.guessYouLike.deckDoneDesc') }}</p>
              <n-button size="small" type="primary" @click="nextBatch">
                {{ t('comp.guessYouLike.refresh') }}
              </n-button>
            </div>
          </transition>
        </div>
      </div>
    </n-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { getMusicDetail } from '@/api/music';
import { getArtistTopSongs, getSimilarSongs } from '@/api/recommend';
import SongItem from '@/components/common/SongItem.vue';
import { usePlayerStore } from '@/store';
import { useFavoriteStore } from '@/store/modules/favorite';
import { useGuessFeedbackStore } from '@/store/modules/guessFeedback';
import { usePlayerCoreStore } from '@/store/modules/playerCore';
import { usePlayHistoryStore } from '@/store/modules/playHistory';
import { usePlaylistStore } from '@/store/modules/playlist';
import { useSettingsStore } from '@/store/modules/settings';
import type { SongResult } from '@/types/music';
import { getImgUrl } from '@/utils';
import {
  allocateSeedWeights,
  applyFeedbackToScore,
  buildArtistWeights,
  type GuessVerdict,
  seedWeightForVerdict
} from '@/utils/guessScoring';

defineOptions({
  name: 'GuessYouLike'
});

const { t } = useI18n();
const router = useRouter();
const playerStore = usePlayerStore();
const playlistStore = usePlaylistStore();
const playerCoreStore = usePlayerCoreStore();
const playHistoryStore = usePlayHistoryStore();
const favoriteStore = useFavoriteStore();
const feedbackStore = useGuessFeedbackStore();
const settingsStore = useSettingsStore();

// 播放历史种子：最近听过的若干首
const MAX_SEEDS = 10;
// 收藏详情批量查询每批数量
const FAVORITE_DETAIL_CHUNK = 200;
// 每批展示上限
const MAX_RESULTS = 20;
// 每个种子请求的相似歌曲数量（扩大候选池，「换一批」可从池中继续挑）
const SIMILAR_LIMIT = 30;
// 模式记忆
const VIEW_MODE_KEY = 'guessViewMode';

interface ScoredCandidate {
  song: SongResult;
  finalScore: number;
  disliked: boolean;
}

const recommendSongs = ref<SongResult[]>([]);
const loading = ref(false);
const loadFailed = ref(false);
const hasHistory = ref(true);
const reasons = ref<Record<string, string>>({});
const viewMode = ref<'list' | 'card'>(
  localStorage.getItem(VIEW_MODE_KEY) === 'list' ? 'list' : 'card'
);

// 候选池（当次加载得到的全部候选及得分，供「换一批」复用，不重新请求/不改变权重）
let candidatePool: ScoredCandidate[] = [];
let batchIds = new Set<number>();

// 抽卡模式状态
const deck = ref<SongResult[]>([]);
const deckIndex = ref(0);
let finalScores: Record<string, number> = {};

const currentCard = computed<SongResult | null>(() => deck.value[deckIndex.value] || null);
const currentReason = computed(() =>
  currentCard.value ? reasons.value[String(currentCard.value.id)] || '' : ''
);
const showControls = computed(
  () => !loading.value && !loadFailed.value && hasHistory.value && recommendSongs.value.length > 0
);
const isCardPlaying = computed(() => {
  const song = currentCard.value;
  return !!song && playerCoreStore.currentSong?.id === song.id && playerCoreStore.isPlaying;
});

/** 可参与推荐的本地历史歌曲（排除播客、本地文件与汽水曲目——汽水 19 位 ID 不能当网易云种子） */
const getSeedHistory = () => {
  const history = (playHistoryStore.musicHistory || []) as Array<any>;
  return history
    .filter((item) => {
      if (!item || item.isPodcast) return false;
      if (item.source === 'qishui') return false;
      if (String(item.playMusicUrl || '').startsWith('local://')) return false;
      const id = Number(item.id);
      return Number.isSafeInteger(id) && id > 0;
    })
    .slice(0, MAX_SEEDS);
};

/** 可参与推荐的本地收藏歌曲 ID（排除 B 站、汽水等非网易云 / 超出安全整数范围的 ID） */
const getFavoriteIds = (): number[] => {
  const ids: number[] = [];
  const seen = new Set<number>();
  ((favoriteStore.favoriteList || []) as Array<number | string>).forEach((raw) => {
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  });
  return ids;
};

interface FavoriteSeedInfo {
  id: number;
  name: string;
  artistId?: number;
  artistName?: string;
}

/** 取全部收藏歌曲并分批补全歌名/歌手信息（本地收藏只存了 ID） */
const loadFavoriteSeedInfos = async (ids: number[]): Promise<FavoriteSeedInfo[]> => {
  if (ids.length === 0) return [];
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += FAVORITE_DETAIL_CHUNK) {
    chunks.push(ids.slice(i, i + FAVORITE_DETAIL_CHUNK));
  }
  const infos: FavoriteSeedInfo[] = [];
  const seen = new Set<number>();
  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const { data } = await getMusicDetail(chunk);
        (data?.songs || []).forEach((song: any) => {
          const id = Number(song?.id);
          if (!Number.isFinite(id) || id <= 0 || seen.has(id)) return;
          seen.add(id);
          const artist = song?.ar?.[0] || song?.artists?.[0];
          const artistId = Number(artist?.id);
          infos.push({
            id,
            name: song?.name || '',
            artistId: Number.isFinite(artistId) && artistId > 0 ? artistId : undefined,
            artistName: artist?.name
          });
        });
      } catch {
        // 单批失败不影响其余收藏
      }
    })
  );
  return infos;
};

interface Seed {
  id: number;
  name: string;
  artistId?: number | string;
  artistName?: string;
  weight: number;
  source: 'favorite' | 'history' | 'feedback';
}

/**
 * 组装种子：
 * - 猜你喜欢里点过“喜欢”的歌曲、收藏歌曲、最近播放历史按设置占比分配权重（默认 5 : 3 : 2）；
 * - 某类没有种子时自动把权重让给其余类别（喜欢 > 收藏 > 播放历史）。
 */
const getSeeds = async (now: number): Promise<Seed[]> => {
  const seeds = new Map<string, Seed>();
  const entries = feedbackStore.entries;

  const addOrBoost = (seed: Seed) => {
    const key = String(seed.id);
    const existing = seeds.get(key);
    if (!existing) {
      seeds.set(key, seed);
      return;
    }
    if (seed.weight > existing.weight) {
      existing.weight = seed.weight;
      existing.source = seed.source;
    }
    if (!existing.artistId && seed.artistId) {
      existing.artistId = seed.artistId;
      existing.artistName = seed.artistName;
    }
  };

  const historyItems = getSeedHistory();
  const favoriteInfos = await loadFavoriteSeedInfos(getFavoriteIds());
  const likedEntries = Object.values(entries).filter(
    (entry) => entry.verdict === 'like' && Number(entry.id) > 0
  );
  const {
    liked: likedBase,
    favorite: favoriteBase,
    history: historyBase
  } = allocateSeedWeights(
    likedEntries.length,
    favoriteInfos.length,
    historyItems.length,
    Number(settingsStore.setData?.guessLikedWeight),
    Number(settingsStore.setData?.guessFavoriteWeight),
    Number(settingsStore.setData?.guessHistoryWeight)
  );

  // 1. 喜欢过的歌曲（全部计入，老喜欢也作数；按 30 天半衰期衰减）
  likedEntries.forEach((entry) => {
    addOrBoost({
      id: Number(entry.id),
      name: entry.name,
      artistId: entry.artistIds?.[0],
      artistName: entry.artist,
      weight: likedBase * seedWeightForVerdict('like', entry.at, now),
      source: 'feedback'
    });
  });

  // 2. 收藏歌曲（全部计入，不只取最近几首；点过喜欢/不喜欢按衰减系数调整）
  favoriteInfos.forEach((item) => {
    const entry = entries[String(item.id)];
    const factor = entry ? seedWeightForVerdict(entry.verdict, entry.at, now) : 1;
    addOrBoost({
      id: item.id,
      name: item.name,
      artistId: item.artistId,
      artistName: item.artistName,
      weight: favoriteBase * factor,
      source: 'favorite'
    });
  });

  // 3. 最近播放历史
  historyItems.forEach((item) => {
    const id = Number(item.id);
    const entry = entries[String(id)];
    const artist = item.ar?.[0] || item.artists?.[0];
    const factor = entry ? seedWeightForVerdict(entry.verdict, entry.at, now) : 1;
    addOrBoost({
      id,
      name: item.name || '',
      artistId: artist?.id,
      artistName: artist?.name,
      weight: historyBase * factor,
      source: 'history'
    });
  });

  return Array.from(seeds.values()).filter((seed) => Number.isFinite(seed.id) && seed.id > 0);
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

/** 按最终得分构建抽卡牌堆：加权随机排序（分数越高越靠前，但带随机性） */
const buildDeck = () => {
  const items = recommendSongs.value.map((song) => {
    const weight = Math.max(finalScores[String(song.id)] || 0, 0.05);
    return { song, key: Math.pow(Math.random(), 1 / weight) };
  });
  items.sort((a, b) => b.key - a.key);
  deck.value = items.map((item) => item.song);
  deckIndex.value = 0;
};

const switchMode = (mode: 'list' | 'card') => {
  if (viewMode.value === mode) return;
  viewMode.value = mode;
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  if (mode === 'card') buildDeck();
};

/** 按最终得分加权随机抽取若干候选（不放回） */
const weightedSample = (items: ScoredCandidate[], count: number): ScoredCandidate[] => {
  const keyed = items.map((item) => ({
    item,
    key: Math.pow(Math.random(), 1 / Math.max(item.finalScore, 0.05))
  }));
  keyed.sort((a, b) => b.key - a.key);
  return keyed.slice(0, count).map((entry) => entry.item);
};

/**
 * 从候选池里挑选一批 20 首：
 * - 首次加载取得分最高的 20 首；
 * - 「换一批」只从池里加权随机挑没展示过的歌，不改权重、不重新请求。
 */
const pickBatch = (initial: boolean): ScoredCandidate[] => {
  const preferred = candidatePool.filter((item) => !item.disliked);
  const disliked = candidatePool.filter((item) => item.disliked);
  const base = preferred.length >= MAX_RESULTS ? preferred : [...preferred, ...disliked];

  if (initial) {
    return base.slice(0, MAX_RESULTS);
  }

  const fresh = base.filter((item) => !batchIds.has(Number(item.song.id)));
  let picked = weightedSample(fresh, MAX_RESULTS);
  if (picked.length < MAX_RESULTS) {
    // 池里新歌不够时，用得分高的旧歌补齐（点数循环）
    const rest = base
      .filter((item) => batchIds.has(Number(item.song.id)))
      .slice(0, MAX_RESULTS - picked.length);
    picked = [...picked, ...rest];
  }
  return picked.sort((a, b) => b.finalScore - a.finalScore);
};

const applyBatch = (picked: ScoredCandidate[]) => {
  recommendSongs.value = picked.map((item) => item.song);
  batchIds = new Set(picked.map((item) => Number(item.song.id)));
  if (viewMode.value === 'card') buildDeck();
};

/** 换一批：只换当前展示的歌曲，不影响评分权重 */
const nextBatch = () => {
  if (loading.value) return;
  if (candidatePool.length === 0) {
    generate();
    return;
  }
  applyBatch(pickBatch(false));
};

const generate = async () => {
  const now = Date.now();
  loading.value = true;
  loadFailed.value = false;
  try {
    const seeds = await getSeeds(now);
    hasHistory.value = seeds.length > 0;
    if (seeds.length === 0) {
      recommendSongs.value = [];
      return;
    }

    const candidates = new Map<number, SongResult>();
    const rawScores = new Map<number, number>();
    const bestSources = new Map<number, { contribution: number; reason: string }>();

    const addCandidate = (raw: any, contribution: number, reason: string) => {
      const song = normalizeSong(raw);
      if (!song) return;
      const id = song.id as number;
      if (!candidates.has(id)) {
        candidates.set(id, song);
        rawScores.set(id, 0);
      }
      rawScores.set(id, (rawScores.get(id) || 0) + contribution);
      const prev = bestSources.get(id);
      if (!prev || contribution > prev.contribution) {
        bestSources.set(id, { contribution, reason });
      }
    };

    const tasks: Promise<void>[] = [];

    // 1. 根据种子歌曲找相似歌曲
    seeds.forEach((seed) => {
      tasks.push(
        (async () => {
          try {
            const { data } = await getSimilarSongs(seed.id, SIMILAR_LIMIT);
            const reasonKey =
              seed.source === 'favorite'
                ? 'comp.guessYouLike.reasonFavorite'
                : seed.source === 'feedback'
                  ? 'comp.guessYouLike.reasonLiked'
                  : 'comp.guessYouLike.reasonSimilar';
            const reason = t(reasonKey, { name: seed.name });
            (data?.songs || []).forEach((song: any) => addCandidate(song, seed.weight, reason));
          } catch {
            // 单首失败不影响整体推荐
          }
        })()
      );
    });

    // 2. 用权重最高的几位种子的歌手热门歌曲补充候选
    [...seeds]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3)
      .forEach((seed) => {
        if (!seed.artistId) return;
        tasks.push(
          (async () => {
            try {
              const { data } = await getArtistTopSongs(seed.artistId as number | string);
              const reasonKey =
                seed.source === 'favorite'
                  ? 'comp.guessYouLike.reasonFavoriteArtist'
                  : seed.source === 'feedback'
                    ? 'comp.guessYouLike.reasonLikedArtist'
                    : 'comp.guessYouLike.reasonArtist';
              const reason = t(reasonKey, { name: seed.artistName || '' });
              (data?.songs || [])
                .slice(0, 20)
                .forEach((song: any) => addCandidate(song, seed.weight * 0.5, reason));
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
    const favoriteIds = new Set(getFavoriteIds());
    const entries = feedbackStore.entries;
    const artistWeights = buildArtistWeights(Object.values(entries), now);

    const scored = Array.from(candidates.values())
      .map((song) => {
        const id = song.id as number;
        const entry = entries[String(id)];
        const artistIds = ((song.ar || []) as any[])
          .map((artist) => Number(artist?.id))
          .filter((artistId) => Number.isFinite(artistId) && artistId > 0);
        const finalScore = applyFeedbackToScore(
          rawScores.get(id) || 0,
          artistIds,
          artistWeights,
          entry?.verdict,
          entry?.at,
          now
        );
        return { song, finalScore, disliked: entry?.verdict === 'dislike' };
      })
      // 听过的歌 / 收藏的歌不再推荐，但点过“喜欢”的可以重复出现
      .filter(({ song }) => {
        const id = Number(song.id);
        return (
          (!historyIds.has(id) && !favoriteIds.has(id)) || entries[String(id)]?.verdict === 'like'
        );
      })
      .sort((a, b) => {
        if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore;
        // 同等分数下优先非 VIP 试听受限歌曲
        const feeA = (a.song as any).fee === 1 ? 1 : 0;
        const feeB = (b.song as any).fee === 1 ? 1 : 0;
        return feeA - feeB;
      });

    candidatePool = scored;
    finalScores = Object.fromEntries(scored.map((item) => [String(item.song.id), item.finalScore]));
    reasons.value = Object.fromEntries(
      scored.map((item) => [
        String(item.song.id),
        bestSources.get(item.song.id as number)?.reason || ''
      ])
    );
    applyBatch(pickBatch(true));
  } catch (error) {
    console.error('Failed to generate recommendations:', error);
    loadFailed.value = true;
    recommendSongs.value = [];
  } finally {
    loading.value = false;
  }
};

const getVerdict = (song: SongResult): GuessVerdict | null => feedbackStore.getVerdict(song.id);

/** 收藏（与播放栏 / 收藏历史页共用 favoriteList） */
const isFavorite = (song: SongResult) => favoriteStore.isFavorite(song.id);

const toggleFavorite = async (song: SongResult, e?: Event) => {
  e?.stopPropagation();
  if (favoriteStore.isFavorite(song.id)) {
    await favoriteStore.removeFromFavorite(song.id);
  } else {
    await favoriteStore.addToFavorite(song.id);
  }
};

/** 列表模式评分：只记分，不改变当前列表（再点一次可取消） */
const rate = (song: SongResult, verdict: GuessVerdict) => {
  feedbackStore.rate(song, verdict);
};

/** 抽卡模式评分：记分后切到下一张 */
const rateCard = (verdict: GuessVerdict) => {
  const song = currentCard.value;
  if (!song) return;
  feedbackStore.rate(song, verdict);
  deckIndex.value += 1;
};

/** 抽卡「换一个」：不评分直接切下一张 */
const skipCard = () => {
  if (!currentCard.value) return;
  deckIndex.value += 1;
};

const artistNames = (song: SongResult) =>
  ((song.ar || []) as any[])
    .map((artist) => artist?.name)
    .filter(Boolean)
    .join(' / ');

const handlePlay = (song: SongResult) => {
  playerStore.prepareSongPlayback(song, recommendSongs.value);
};

const toggleCardPlay = async () => {
  const song = currentCard.value;
  if (!song) return;
  if (playerCoreStore.currentSong?.id === song.id) {
    await playlistStore.setPlay(song);
    return;
  }
  // 先以当前推荐列表作为播放上下文，再真正开始播放
  handlePlay(song);
  await playlistStore.setPlay(song);
};

onMounted(() => {
  generate();
});
</script>

<style lang="scss" scoped>
.guess-page {
  position: relative;
}

/* ── 模式切换 ─────────────────────────────────────── */
.mode-switch {
  display: inline-flex;
  align-items: center;
  height: 34px;
  padding: 3px;
  gap: 2px;
  border-radius: 9999px;
  background: #f3f4f6;
}
.dark .mode-switch {
  background: #1f2937;
}
.mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: #6b7280;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.2s;
}
.mode-btn:hover {
  color: #111827;
}
.dark .mode-btn:hover {
  color: #f9fafb;
}
.mode-btn--on,
.mode-btn--on:hover {
  background: #22c55e;
  color: #fff;
}

/* ── 列表模式：评分按钮（放进歌曲行右侧的椭圆操作按钮内） ── */
.guess-row {
  padding-right: 8px;
}
.guess-votes {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
}
.guess-vote {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: #9ca3af;
  font-size: 17px;
  cursor: pointer;
  transition: all 0.15s;
}
.guess-vote:hover {
  background: #f3f4f6;
  color: #4b5563;
}
.dark .guess-vote:hover {
  background: #1f2937;
  color: #d1d5db;
}
.guess-vote--fav,
.guess-vote--fav:hover {
  color: #ef4444;
  background: #fef2f2;
}
.dark .guess-vote--fav,
.dark .guess-vote--fav:hover {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.12);
}
.guess-favorite .iconfont {
  font-size: 18px;
}
.guess-vote--like,
.guess-vote--like:hover {
  color: #22c55e;
  background: #f0fdf4;
}
.dark .guess-vote--like,
.dark .guess-vote--like:hover {
  color: #22c55e;
  background: rgba(34, 197, 94, 0.12);
}
.guess-vote--dislike,
.guess-vote--dislike:hover {
  color: #ef4444;
  background: #fef2f2;
}
.dark .guess-vote--dislike,
.dark .guess-vote--dislike:hover {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.12);
}

/* ── 抽卡模式 ─────────────────────────────────────── */
.guess-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 400px;
  padding: 16px 20px 16px;
  border-radius: 24px;
  border: 1px solid #f3f4f6;
  background: #fff;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.08);
}
.dark .guess-card {
  border-color: #1f2937;
  background: #111827;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
}
.guess-cover {
  width: min(100%, clamp(150px, calc(100vh - 510px), 360px));
  margin: 0 auto;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 16px;
  background: #f3f4f6;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.dark .guess-cover {
  background: #1f2937;
}

.card-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: none;
  background: transparent;
  color: #6b7280;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.card-action-circle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 9999px;
  border: 1.5px solid #e5e7eb;
  background: #fff;
  color: #4b5563;
  font-size: 18px;
  transition: all 0.18s;
}
.dark .card-action-circle {
  border-color: #374151;
  background: #1f2937;
  color: #d1d5db;
}
.card-action--dislike:hover .card-action-circle {
  border-color: #fca5a5;
  background: #fef2f2;
  color: #ef4444;
}
.card-action--like:hover .card-action-circle {
  border-color: #86efac;
  background: #f0fdf4;
  color: #22c55e;
}
.dark .card-action--dislike:hover .card-action-circle {
  border-color: #7f1d1d;
  background: rgba(239, 68, 68, 0.12);
  color: #ef4444;
}
.dark .card-action--like:hover .card-action-circle {
  border-color: #166534;
  background: rgba(34, 197, 94, 0.12);
  color: #22c55e;
}
.card-action:active .card-action-circle {
  transform: scale(0.94);
}
.card-play {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: none;
  border-radius: 9999px;
  background: #22c55e;
  color: #fff;
  font-size: 22px;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(34, 197, 94, 0.35);
  transition:
    transform 0.18s,
    box-shadow 0.18s;
}
.card-play:hover {
  transform: scale(1.06);
}
.card-play:active {
  transform: scale(0.96);
}
.card-skip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding: 4px 14px;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: #9ca3af;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
}
.card-skip:hover {
  background: #f3f4f6;
  color: #4b5563;
}
.dark .card-skip:hover {
  background: #1f2937;
  color: #d1d5db;
}

/* 卡片切换动画 */
.card-swap-enter-active,
.card-swap-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.22s cubic-bezier(0.34, 1.2, 0.64, 1);
}
.card-swap-enter-from {
  opacity: 0;
  transform: translateX(26px) scale(0.97);
}
.card-swap-leave-to {
  opacity: 0;
  transform: translateX(-26px) scale(0.97);
}
</style>
