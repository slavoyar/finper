<template>
  <article class="doc">
    <router-link class="doc-back" to="/">{{ t('common.back') }}</router-link>
    <h1>{{ t(`${kind}.title`) }}</h1>
    <p>{{ t(`${kind}.updated`) }}</p>
    <p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

const route = useRoute();
const { t, tm } = useI18n();
const kind = computed(() => (route.path.includes('privacy') ? 'privacy' : 'terms'));
const paragraphs = computed(() => {
  const value = tm(`${kind.value}.paragraphs`);
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
});
</script>
