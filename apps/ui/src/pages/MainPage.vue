<template>
  <main class="screen">
    <h1>{{ t('bonds.title') }}</h1>
    <button class="filters-open" type="button" @click="openFilters">{{ t('bonds.filters.open') }}</button>
    <p class="summary">{{ summary }}</p>

    <ul v-if="store.loading && !store.items.length" class="skeletons" aria-busy="true">
      <li v-for="n in 6" :key="n" class="skeleton" />
    </ul>

    <ul v-else class="bond-list">
      <li v-for="bond in store.items" :key="bond.id">
        <a
          class="bond"
          :href="`https://www.tbank.ru/invest/bonds/${bond.ticker}/`"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="name">{{ bond.name }}</span>
          <span class="yield">
            <span class="sr">{{ t('bonds.yield') }}</span>
            {{ yieldText(bond.yield) }}
          </span>
          <span class="meta">{{ money(bond.lastPrice, bond.currency) }} · {{ tenor(bond.maturityDate) }}</span>
          <span class="meta" :class="riskClass(bond.riskLevel)">{{ riskName(bond.riskLevel) }}</span>
        </a>
      </li>
    </ul>

    <div v-if="invalid" class="status" role="alert">
      <p>{{ t('bonds.filters.invalid') }}</p>
      <button class="text-button" type="button" @click="clearMonths">{{ t('bonds.filters.clearMonths') }}</button>
    </div>
    <div v-else-if="store.error" class="status" role="alert">
      <p>{{ t('bonds.loadError') }}</p>
      <button class="text-button" type="button" @click="store.retry()">{{ t('bonds.tryAgain') }}</button>
    </div>
    <div v-else-if="!store.loading && !store.items.length" class="status">
      <p>{{ t('bonds.empty') }}</p>
      <p v-if="monthPhrase">{{ t('bonds.emptyMonths') }} {{ monthPhrase }}</p>
      <button v-if="hasMonths" class="text-button" type="button" @click="clearMonths">
        {{ t('bonds.filters.clearMonths') }}
      </button>
    </div>
    <p v-else-if="store.loadingMore" class="summary">{{ t('bonds.loading') }}</p>
    <div ref="sentinel" />

    <nav class="legal">
      <router-link to="/privacy-policy">{{ t('privacy.title') }}</router-link>
      <router-link to="/terms-of-use">{{ t('terms.title') }}</router-link>
    </nav>

    <dialog ref="sheet" class="sheet" aria-labelledby="filter-title" @click="onSheetClick">
      <h2 id="filter-title">{{ t('bonds.filters.title') }}</h2>
      <fieldset class="group">
        <legend>{{ t('bonds.filters.risk') }}</legend>
        <label v-for="level in levels" :key="level" class="choice" :style="{ '--choice': riskColor(level) }">
          <input type="checkbox" :checked="store.filters.risks.includes(level)" @change="toggleRisk(level)" />
          <span :class="riskClass(level)">{{ riskName(level) }}</span>
        </label>
      </fieldset>
      <fieldset class="group">
        <legend>{{ t('bonds.filters.months') }}</legend>
        <div class="months">
          <label>
            {{ t('bonds.filters.min') }}
            <input v-model="minDraft" type="number" min="0" inputmode="numeric" @change="commitMonths" />
          </label>
          <label>
            {{ t('bonds.filters.max') }}
            <input v-model="maxDraft" type="number" min="0" inputmode="numeric" @change="commitMonths" />
          </label>
        </div>
        <p v-if="invalid" class="field-error">{{ t('bonds.filters.invalid') }}</p>
        <button v-if="hasMonths" class="text-button" type="button" @click="clearMonths">
          {{ t('bonds.filters.clearMonths') }}
        </button>
      </fieldset>
      <fieldset class="group">
        <legend>{{ t('bonds.filters.sort') }}</legend>
        <label v-for="option in sorts" :key="option.key" class="choice">
          <input
            type="radio"
            name="bond-sort"
            :checked="store.filters.sort === option.sort && store.filters.order === option.order"
            @change="store.setFilters({ ...store.filters, sort: option.sort, order: option.order })"
          />
          <span>{{ t(option.key) }}</span>
        </label>
      </fieldset>
      <button class="close" type="button" @click="closeFilters">{{ t('common.close') }}</button>
    </dialog>
  </main>
</template>

<script setup lang="ts">
import { type BondFilters, monthsUntil, useBondsStore } from '@entities/bonds';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t, locale } = useI18n();
const store = useBondsStore();
const sheet = ref<HTMLDialogElement>();
const sentinel = ref<HTMLElement>();
const minDraft = ref('');
const maxDraft = ref('');
const levels = [1, 2, 3] as const;
const sorts = [
  { key: 'bonds.sort.yieldDesc', sort: 'yield', order: 'desc' },
  { key: 'bonds.sort.yieldAsc', sort: 'yield', order: 'asc' },
  { key: 'bonds.sort.maturityAsc', sort: 'maturity', order: 'asc' },
  { key: 'bonds.sort.maturityDesc', sort: 'maturity', order: 'desc' },
] as const satisfies ReadonlyArray<{ key: string; sort: BondFilters['sort']; order: BondFilters['order'] }>;

const invalid = computed(
  () =>
    store.filters.minMonths != null &&
    store.filters.maxMonths != null &&
    store.filters.minMonths > store.filters.maxMonths
);
const hasMonths = computed(() => store.filters.minMonths != null || store.filters.maxMonths != null);
const monthPhrase = computed(() => {
  const { minMonths: min, maxMonths: max } = store.filters;
  if (min != null && max != null) return t('bonds.filters.between', { min, max });
  if (min != null) return t('bonds.filters.atLeast', { min });
  if (max != null) return t('bonds.filters.atMost', { max });
  return '';
});
const summary = computed(() => {
  const names = store.filters.risks.map((level) => riskName(level));
  const risk = t('bonds.riskCaption', { value: names.length ? names.join(', ') : t('bonds.riskLevel.any') });
  const sort = sorts.find((option) => option.sort === store.filters.sort && option.order === store.filters.order);
  const parts = [risk, t(sort?.key ?? 'bonds.sort.yieldDesc')];
  if (monthPhrase.value) parts.push(monthPhrase.value);
  return parts.join(' · ');
});

function riskName(level: number) {
  if (level === 2) return t('bonds.riskLevel.medium');
  if (level === 3) return t('bonds.riskLevel.high');
  return t('bonds.riskLevel.low');
}

function riskClass(level: number) {
  if (level === 2) return 'risk-mid';
  if (level === 3) return 'risk-high';
  return 'risk-low';
}

function riskColor(level: number) {
  if (level === 2) return 'var(--risk-mid)';
  if (level === 3) return 'var(--risk-high)';
  return 'var(--risk-low)';
}

function money(value: number, currency: string) {
  const formatted = new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return currency.toUpperCase() === 'RUB' ? `${formatted}\u00a0₽` : `${formatted}\u00a0${currency}`;
}

function yieldText(value?: number) {
  if (value == null) return '—';
  const formatted = new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value * 100);
  return `${formatted}%`;
}

function tenor(iso: string) {
  const part = monthsUntil(iso);
  return t(part.unit === 'month' ? 'bonds.months' : 'bonds.days', part.n);
}

function toggleRisk(level: number) {
  const risks = store.filters.risks.includes(level)
    ? store.filters.risks.filter((risk) => risk !== level)
    : [...store.filters.risks, level].sort((a, b) => a - b);
  store.setFilters({ ...store.filters, risks });
}

function commitMonths() {
  const min = minDraft.value === '' ? null : Number(minDraft.value);
  const max = maxDraft.value === '' ? null : Number(maxDraft.value);
  store.setFilters({
    ...store.filters,
    minMonths: min != null && Number.isFinite(min) && min >= 0 ? Math.floor(min) : null,
    maxMonths: max != null && Number.isFinite(max) && max >= 0 ? Math.floor(max) : null,
  });
}

function clearMonths() {
  minDraft.value = '';
  maxDraft.value = '';
  store.setFilters({ ...store.filters, minMonths: null, maxMonths: null });
}

async function openFilters() {
  minDraft.value = store.filters.minMonths == null ? '' : String(store.filters.minMonths);
  maxDraft.value = store.filters.maxMonths == null ? '' : String(store.filters.maxMonths);
  await nextTick();
  sheet.value?.showModal();
  store.prefetch();
}

function closeFilters() {
  sheet.value?.close();
}

function onSheetClick(event: MouseEvent) {
  if (event.target === sheet.value) closeFilters();
}

function maybeMore() {
  const el = sentinel.value;
  if (!el || !store.hasMore || store.loading || store.loadingMore || store.error) return;
  if (el.getBoundingClientRect().top <= window.innerHeight + 48) store.loadMore();
}

let observer: IntersectionObserver | undefined;

onMounted(() => {
  store.load();
  observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) store.loadMore();
  });
  if (sentinel.value) observer.observe(sentinel.value);
});

onUnmounted(() => observer?.disconnect());

watch(
  () => [store.loading, store.loadingMore, store.items.length] as const,
  async ([loading, loadingMore]) => {
    if (loading || loadingMore) return;
    await nextTick();
    maybeMore();
  }
);
</script>
