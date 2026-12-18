<template>
  <section class="hot-search-section">
    <!-- Section Header -->
    <div class="mb-6 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <h2 class="text-xl font-bold tracking-tight text-neutral-900 md:text-2xl dark:text-white">
          {{ pageTitle }}
        </h2>
        <div class="h-1.5 w-1.5 rounded-full bg-primary" />
      </div>
      <button
        class="group flex items-center gap-1.5 text-sm font-semibold text-neutral-400 transition-colors hover:text-primary dark:text-neutral-500 dark:hover:text-white"
        @click="goSearchPage"
      >
        <span>{{ t('comp.more') }}</span>
        <i class="ri-arrow-right-s-line text-base transition-transform group-hover:translate-x-1" />
      </button>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div v-for="i in 8" :key="i" class="h-[72px] rounded-2xl skeleton-shimmer" />
    </div>

    <!-- Hot Search Grid -->
    <div
      v-else-if="hotList.length > 0"
      class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      <div
        v-for="(item, index) in hotList"
        :key="`${item.searchWord}-${index}`"
        class="hot-search-card group flex cursor-pointer items-center gap-3 rounded-2xl bg-neutral-50 p-4 transition-all duration-300 animate-item hover:bg-neutral-100 dark:bg-neutral-900/50 dark:hover:bg-neutral-800/50"
        :style="{ animationDelay: calculateAnimationDelay(index, 0.03) }"
        @click="handleSearch(item.searchWord)"
      >
        <span
          class="w-7 flex-shrink-0 text-lg font-bold italic transition-colors duration-300"
          :class="index < 3 ? 'text-primary' : 'text-neutral-300 dark:text-neutral-700'"
        >
          {{ String(index + 1).padStart(2, '0') }}
        </span>
        <div class="min-w-0 flex-1">
          <p
            class="truncate text-sm font-semibold text-neutral-900 transition-colors group-hover:text-primary dark:text-white"
          >
            {{ item.searchWord }}
          </p>
          <p v-if="item.content" class="mt-0.5 truncate text-xs text-neutral-400">
            {{ item.content }}
          </p>
        </div>
        <img
          v-if="item.iconUrl"
          :src="item.iconUrl"
          class="h-4 flex-shrink-0 object-contain opacity-80"
          alt=""
        />
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="flex flex-col items-center justify-center py-16 text-neutral-400">
      <i class="ri-search-line mb-3 text-4xl opacity-20" />
      <p class="text-sm font-medium">{{ t('comp.hotSearch.empty') }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { getHotSearch } from '@/api/home';
import { useSearchStore } from '@/store/modules/search';
import type { IHotSearch } from '@/types/search';
import { calculateAnimationDelay } from '@/utils';

const props = defineProps<{
  title?: string;
}>();

const { t } = useI18n();
const pageTitle = computed(() => props.title || t('comp.hotSearch.title'));
const router = useRouter();
const searchStore = useSearchStore();

const hotList = ref<IHotSearch['data']>([]);
const loading = ref(true);

const loadHotSearch = async () => {
  try {
    const { data } = await getHotSearch();
    hotList.value = data?.data || [];
  } catch (error) {
    console.error('Failed to fetch hot search:', error);
    hotList.value = [];
  } finally {
    loading.value = false;
  }
};

// 与搜索页保持一致：记录搜索历史
const saveSearchHistory = (keyword: string, type: number) => {
  const raw = localStorage.getItem('searchHistory');
  const history: Array<{ keyword: string; type: number }> = raw ? JSON.parse(raw) : [];
  const index = history.findIndex((item) => item.keyword === keyword);
  if (index > -1) history.splice(index, 1);
  history.unshift({ keyword, type });
  if (history.length > 20) history.pop();
  localStorage.setItem('searchHistory', JSON.stringify(history));
};

const handleSearch = (keyword: string) => {
  if (!keyword) return;
  const type = searchStore.searchType;
  saveSearchHistory(keyword, type);
  searchStore.searchValue = keyword;
  router.push({
    path: '/search-result',
    query: { keyword, type }
  });
};

const goSearchPage = () => {
  router.push('/search');
};

onMounted(() => {
  loadHotSearch();
});
</script>
