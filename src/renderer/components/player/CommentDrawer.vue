<template>
  <!-- 透明遮罩层，点击任意位置关闭 -->
  <div v-if="internalVisible" class="fixed-overlay" @click="closePanel"></div>

  <div
    v-if="internalVisible"
    class="comment-panel"
    :class="[
      'animate__animated',
      closing
        ? isMobile
          ? 'animate__slideOutDown'
          : 'animate__slideOutRight'
        : isMobile
          ? 'animate__slideInUp'
          : 'animate__slideInRight'
    ]"
    @animationend="onAnimationEnd"
  >
    <div class="comment-panel-header">
      <div class="title">
        <span>{{ t('player.comments.title') }}</span>
        <span v-if="total > 0" class="comment-total">
          {{ t('player.comments.total', { count: total.toLocaleString() }) }}
        </span>
      </div>
      <div class="close-btn" @click="closePanel">
        <i class="iconfont ri-close-line"></i>
      </div>
    </div>

    <div v-if="targetSongName" class="comment-target-song" :title="targetSongName">
      <i class="iconfont ri-music-2-line"></i>
      <span>{{ targetSongName }}</span>
    </div>

    <!-- 换源后音频版本可能与网易云评论不一致，固定标注来源 -->
    <div class="comment-source">
      <i class="iconfont ri-netease-cloud-music-line"></i>
      <span>{{ t('player.comments.source') }}</span>
    </div>

    <div class="comment-panel-content">
      <div v-if="initialLoading" class="comment-state">
        <n-spin size="small" />
        <p>{{ t('player.comments.loading') }}</p>
      </div>

      <div v-else-if="loadError" class="comment-state">
        <n-empty :description="t('player.comments.loadFailed')">
          <template #extra>
            <n-button size="small" @click="loadComments(true)">
              {{ t('player.comments.retry') }}
            </n-button>
          </template>
        </n-empty>
      </div>

      <div v-else-if="!currentSongId" class="comment-state">
        <n-empty :description="t('player.comments.noSong')" />
      </div>

      <template v-else>
        <div v-if="comments.length === 0" class="comment-state">
          <n-empty :description="t('player.comments.empty')" />
        </div>

        <template v-else>
          <div class="comment-list-wrapper">
            <n-virtual-list
              class="comment-virtual-list"
              :items="comments"
              :item-size="108"
              item-resizable
              @scroll="handleScroll"
            >
              <template #default="{ item }">
                <div class="comment-item">
                  <n-image
                    :src="getAvatar(item.user?.avatarUrl)"
                    class="comment-avatar"
                    fallback-src="/placeholder.png"
                    object-fit="cover"
                    preview-disabled
                    lazy
                  />
                  <div class="comment-main">
                    <div class="comment-meta">
                      <span class="nickname">{{ item.user?.nickname || '' }}</span>
                      <span class="time">{{ formatTime(item.time) }}</span>
                    </div>
                    <div class="comment-text">{{ item.content }}</div>
                    <div class="comment-footer">
                      <span v-if="formatLocation(item.ipLocation)" class="location">
                        {{ formatLocation(item.ipLocation) }}
                      </span>
                      <span class="likes">
                        <i class="iconfont ri-thumb-up-line"></i>
                        {{ formatLikes(item.likedCount) }}
                      </span>
                    </div>
                  </div>
                </div>
              </template>
            </n-virtual-list>
          </div>

          <div class="comment-list-footer">
            <template v-if="loadingMore">
              <n-spin :size="14" />
              <span>{{ t('player.comments.loading') }}</span>
            </template>
            <button
              v-else-if="loadMoreError"
              class="footer-action"
              type="button"
              @click="loadComments(false)"
            >
              {{ t('player.comments.loadFailed') }} · {{ t('player.comments.retry') }}
            </button>
            <button
              v-else-if="hasMore"
              class="footer-action"
              type="button"
              @click="loadComments(false)"
            >
              {{ t('player.comments.loadMore') }}
            </button>
            <span v-else>{{ t('player.comments.noMore') }}</span>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { getMusicComments, type MusicComment } from '@/api/comment';
import { usePlayerStore } from '@/store/modules/player';
import { getImgUrl, isMobile } from '@/utils';

const PAGE_SIZE = 20;

const { t } = useI18n();
const playerStore = usePlayerStore();

// 内部状态控制组件的可见性
const internalVisible = ref(false);
const closing = ref(false);

const show = computed({
  get: () => playerStore.commentDrawerVisible,
  set: (value: boolean) => {
    playerStore.setCommentDrawerVisible(value);
  }
});

// 优先展示从歌曲列表点开的指定歌曲，否则跟随当前播放歌曲
const targetSongName = computed(() => playerStore.commentDrawerTarget?.name || '');

const currentSongId = computed<number | null>(() => {
  const id = playerStore.commentDrawerTarget?.id ?? playerStore.playMusic?.id;
  if (id === undefined || id === null || id === '') return null;
  const num = Number(id);
  return Number.isFinite(num) && num > 0 ? num : null;
});

const comments = ref<MusicComment[]>([]);
const total = ref(0);
const offset = ref(0);
const hasMore = ref(true);
const initialLoading = ref(false);
const loadingMore = ref(false);
const loadError = ref(false);
const loadMoreError = ref(false);
let requestSeq = 0;

const resetState = () => {
  requestSeq++;
  comments.value = [];
  total.value = 0;
  offset.value = 0;
  hasMore.value = false;
  initialLoading.value = false;
  loadingMore.value = false;
  loadError.value = false;
  loadMoreError.value = false;
};

const loadComments = async (reset: boolean) => {
  const id = currentSongId.value;
  if (!id) {
    resetState();
    return;
  }
  if (!reset && (initialLoading.value || loadingMore.value || !hasMore.value)) return;

  if (reset) {
    requestSeq++;
    comments.value = [];
    total.value = 0;
    offset.value = 0;
    hasMore.value = true;
    loadError.value = false;
    loadMoreError.value = false;
    loadingMore.value = false;
    initialLoading.value = true;
  } else {
    loadingMore.value = true;
    loadMoreError.value = false;
  }

  const seq = requestSeq;
  try {
    const res = await getMusicComments(id, reset ? 0 : offset.value, PAGE_SIZE);
    if (seq !== requestSeq) return;
    const data = res.data;
    const list = Array.isArray(data?.comments) ? data.comments : [];
    comments.value = reset ? list : [...comments.value, ...list];
    offset.value = (reset ? 0 : offset.value) + list.length;
    total.value = Number(data?.total ?? 0);
    hasMore.value = Boolean(data?.more) && list.length > 0;
  } catch (error) {
    if (seq !== requestSeq) return;
    console.error('[comment] 获取评论失败:', error);
    if (reset) loadError.value = true;
    else loadMoreError.value = true;
  } finally {
    if (seq === requestSeq) {
      initialLoading.value = false;
      loadingMore.value = false;
    }
  }
};

// 打开时加载；切换歌曲时如果面板开着，跟随刷新
watch(
  show,
  (newValue) => {
    if (newValue) {
      internalVisible.value = true;
      closing.value = false;
      loadComments(true);
    } else if (internalVisible.value) {
      closing.value = true;
    }
  },
  { immediate: true }
);

watch(currentSongId, () => {
  if (show.value) {
    loadComments(true);
  }
});

const handleScroll = (event: Event) => {
  const el = event.target as HTMLElement | null;
  if (!el) return;
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
    if (hasMore.value && !loadingMore.value && !initialLoading.value && !loadMoreError.value) {
      loadComments(false);
    }
  }
};

const closePanel = () => {
  show.value = false;
};

const onAnimationEnd = () => {
  if (closing.value) {
    internalVisible.value = false;
  }
};

const getAvatar = (url?: string) => {
  if (!url) return '';
  return getImgUrl(url.replace(/^http:\/\//, 'https://'), '100y100');
};

const pad = (value: number) => String(value).padStart(2, '0');

const formatTime = (time: number) => {
  if (!time) return '';
  const diff = Date.now() - time;
  if (diff < 60_000) return t('player.comments.justNow');
  if (diff < 3_600_000) {
    return t('player.comments.minutesAgo', { count: Math.floor(diff / 60_000) });
  }
  if (diff < 86_400_000) {
    return t('player.comments.hoursAgo', { count: Math.floor(diff / 3_600_000) });
  }
  if (diff < 30 * 86_400_000) {
    return t('player.comments.daysAgo', { count: Math.floor(diff / 86_400_000) });
  }
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const formatLikes = (count?: number) => {
  if (!count || count <= 0) return '0';
  return count.toLocaleString();
};

// 接口真实返回的 ipLocation 是对象（{ ip, location, userId }），兼容 JSON 字符串/纯文本
const formatLocation = (ipLocation?: MusicComment['ipLocation']) => {
  if (!ipLocation) return '';
  if (typeof ipLocation === 'object') {
    return typeof ipLocation.location === 'string' ? ipLocation.location : '';
  }
  if (typeof ipLocation === 'string') {
    const text = ipLocation.trim();
    if (!text.startsWith('{')) return text;
    try {
      const parsed = JSON.parse(text);
      return typeof parsed?.location === 'string' ? parsed.location : '';
    } catch {
      return '';
    }
  }
  return '';
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && internalVisible.value) {
    closePanel();
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
});
</script>

<style lang="scss" scoped>
.fixed-overlay {
  @apply fixed inset-0 z-[999999];
  pointer-events: auto;
  cursor: default;
}

.comment-panel {
  @apply fixed right-0 z-[9999999] rounded-l-xl overflow-hidden flex flex-col;
  width: 380px;
  height: 70vh;
  top: 15vh;
  animation-duration: 0.4s !important;
  @apply bg-light dark:bg-dark shadow-2xl dark:border dark:border-gray-700;

  &-header {
    @apply flex items-center justify-between px-4 py-2 border-b border-gray-100 dark:border-gray-900 flex-shrink-0;
    backdrop-filter: blur(10px);
    background-color: rgba(255, 255, 255, 0.7);

    .dark & {
      background-color: rgba(18, 18, 18, 0.7);
    }

    .title {
      @apply flex items-center text-base font-medium text-gray-800 dark:text-gray-200;
    }

    .comment-total {
      @apply ml-2 text-xs font-normal text-gray-400 dark:text-gray-500;
    }

    .close-btn {
      @apply w-8 h-8 flex items-center justify-center rounded-full cursor-pointer text-gray-800 dark:text-gray-200;
      @apply hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors;

      .iconfont {
        @apply text-xl;
      }
    }
  }

  &-content {
    @apply flex-1 min-h-0 flex flex-col overflow-hidden;
  }
}

.comment-target-song {
  @apply flex items-center gap-1.5 px-4 py-1.5 text-xs text-gray-600 dark:text-gray-300 flex-shrink-0;
  @apply bg-green-50/60 dark:bg-green-900/10 border-b border-gray-100 dark:border-gray-800;

  .iconfont {
    @apply text-sm text-green-500 flex-shrink-0;
  }

  span {
    @apply truncate;
  }
}

.comment-source {
  @apply flex items-center gap-1.5 px-4 py-1.5 text-xs text-gray-500 dark:text-gray-400 flex-shrink-0;
  @apply bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800;

  .iconfont {
    @apply text-sm text-red-500 flex-shrink-0;
  }

  span {
    @apply leading-4;
  }
}

.comment-state {
  @apply flex flex-col items-center justify-center gap-3 flex-1 h-full text-sm text-gray-400 dark:text-gray-500;
}

.comment-list-wrapper {
  @apply flex-1 min-h-0;
}

.comment-virtual-list {
  height: 100%;
}

.comment-item {
  @apply flex gap-2.5 px-4 py-3 border-b border-gray-50 dark:border-gray-900;
  &:hover {
    @apply bg-light-100 dark:bg-dark-100;
  }
}

.comment-avatar {
  @apply w-9 h-9 rounded-full flex-shrink-0 overflow-hidden bg-gray-100 dark:bg-gray-800;

  :deep(img) {
    @apply w-full h-full object-cover;
  }
}

.comment-main {
  @apply flex-1 min-w-0;
}

.comment-meta {
  @apply flex items-center gap-2 leading-5;

  .nickname {
    @apply text-[13px] font-medium text-gray-600 dark:text-gray-300 truncate;
  }

  .time {
    @apply text-xs text-gray-400 dark:text-gray-500 flex-shrink-0;
  }
}

.comment-text {
  @apply mt-1 text-sm leading-5 text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words;
}

.comment-footer {
  @apply mt-1.5 flex items-center justify-between text-xs text-gray-400 dark:text-gray-500;

  .likes {
    @apply flex items-center gap-1 flex-shrink-0;

    .iconfont {
      @apply text-[13px];
    }
  }
}

.comment-list-footer {
  @apply flex items-center justify-center gap-2 h-9 flex-shrink-0 text-xs text-gray-400 dark:text-gray-500;
  @apply border-t border-gray-50 dark:border-gray-900;

  .footer-action {
    @apply cursor-pointer bg-transparent border-0 text-xs text-gray-400 dark:text-gray-500 hover:text-green-500 transition-colors;
  }
}

// 移动端适配（与播放列表抽屉一致，改为底部弹出）
@media (max-width: 768px) {
  .comment-panel {
    width: 100%;
    height: 80vh;
    top: auto;
    bottom: 0;
    border-radius: 30px 30px 0 0;
    border-left: none;
    border-top: 1px solid theme('colors.gray.200');
    box-shadow: 0 -5px 20px rgba(0, 0, 0, 0.1);

    &-header {
      @apply text-center relative px-4;

      &::before {
        content: '';
        position: absolute;
        top: -15px;
        left: 50%;
        transform: translateX(-50%);
        width: 40px;
        height: 5px;
        border-radius: 5px;
        background-color: rgba(150, 150, 150, 0.3);
      }
    }
  }
}
</style>
