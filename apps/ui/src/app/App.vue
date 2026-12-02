<template>
  <div class="phone">
    <router-view />
  </div>
</template>

<script setup lang="ts">
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

const { t, locale } = useI18n();
const route = useRoute();

watch(
  [() => route.meta.title, locale],
  () => {
    const key = typeof route.meta.title === 'string' ? route.meta.title : 'bonds.title';
    document.title = t(key);
    document.documentElement.lang = locale.value;
  },
  { immediate: true }
);
</script>
