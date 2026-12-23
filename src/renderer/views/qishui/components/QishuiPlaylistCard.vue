<template>
  <div class="qs-pl-card group" @click="emit('select')">
    <div class="qs-pl-cover">
      <img
        v-if="coverUrl && !coverFailed"
        :src="coverUrl"
        :alt="title"
        loading="lazy"
        @error="coverFailed = true"
      />
      <i v-else :class="icon || 'ri-music-2-line'" />
      <span v-if="badge" class="qs-pl-badge">{{ badge }}</span>
      <div class="qs-pl-play">
        <i :class="icon || 'ri-play-fill'" />
      </div>
    </div>
    <div class="qs-pl-title" :title="title">{{ title }}</div>
    <div v-if="subtitle" class="qs-pl-sub" :title="subtitle">{{ subtitle }}</div>
  </div>
</template>

<script lang="ts" setup>
import { ref } from 'vue';

defineProps<{
  title: string;
  coverUrl?: string;
  subtitle?: string;
  badge?: string;
  icon?: string;
}>();

const emit = defineEmits<{
  (e: 'select'): void;
}>();

const coverFailed = ref(false);
</script>

<style scoped>
.qs-pl-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  cursor: pointer;
}

.qs-pl-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 16px;
  overflow: hidden;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-size: 30px;
  transition: transform 0.2s;
}
.dark .qs-pl-cover {
  background: #1f2937;
  color: #6b7280;
}
.qs-pl-card:hover .qs-pl-cover {
  transform: translateY(-2px);
}
.qs-pl-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.qs-pl-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 10.5px;
  font-weight: 600;
  backdrop-filter: blur(4px);
}

.qs-pl-play {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 34px;
  height: 34px;
  border-radius: 9999px;
  background: #22c55e;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity 0.2s,
    transform 0.2s;
  box-shadow: 0 6px 16px rgba(34, 197, 94, 0.35);
}
.qs-pl-card:hover .qs-pl-play {
  opacity: 1;
  transform: translateY(0);
}

.qs-pl-title {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dark .qs-pl-title {
  color: #f3f4f6;
}
.qs-pl-sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: #9ca3af;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
