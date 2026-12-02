<template>
  <div class="phone">
  <main class="gate">
    <h1>{{ t('telegram.title') }}</h1>
    <p>{{ t('telegram.body') }}</p>
    <a :href="link">{{ t('telegram.open') }}</a>
  </main>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const link = 'https://t.me/SlavoyarInvestmentsBot';
</script>
