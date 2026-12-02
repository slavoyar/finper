import { BondDto, BondPageDto } from '@finper/shared';
import { defineStore } from 'pinia';
import { ref } from 'vue';

import { bondsService } from '../api';

export const FILTER_KEY = 'finper:bond-filters';

export type BondFilters = {
  risks: number[];
  sort: 'yield' | 'maturity';
  order: 'asc' | 'desc';
  minMonths: number | null;
  maxMonths: number | null;
};

type CacheEntry = { items: BondDto[]; page: number; hasMore: boolean };

const defaultFilters = (): BondFilters => ({
  risks: [1],
  sort: 'yield',
  order: 'desc',
  minMonths: null,
  maxMonths: null,
});

function monthOf(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export function normalizeFilters(value: unknown): BondFilters {
  const raw = value && typeof value === 'object' ? (value as Partial<BondFilters>) : {};
  const risks = Array.isArray(raw.risks)
    ? [...new Set(raw.risks.map(Number).filter((n) => n === 1 || n === 2 || n === 3))].sort((a, b) => a - b)
    : defaultFilters().risks;
  return {
    risks,
    sort: raw.sort === 'maturity' ? 'maturity' : 'yield',
    order: raw.order === 'asc' ? 'asc' : 'desc',
    minMonths: monthOf(raw.minMonths),
    maxMonths: monthOf(raw.maxMonths),
  };
}

export function readFilters(): BondFilters {
  try {
    return normalizeFilters(JSON.parse(localStorage.getItem(FILTER_KEY) || ''));
  } catch {
    return defaultFilters();
  }
}

export function filtersKey(filters: BondFilters) {
  return JSON.stringify([filters.risks, filters.sort, filters.order, filters.minMonths, filters.maxMonths]);
}

export function rangeInvalid(filters: BondFilters) {
  return filters.minMonths != null && filters.maxMonths != null && filters.minMonths > filters.maxMonths;
}

export function toQuery(filters: BondFilters, page: number) {
  const params = new URLSearchParams();
  for (const risk of filters.risks) params.append('risk', String(risk));
  params.set('sort', filters.sort);
  params.set('order', filters.order);
  if (filters.minMonths != null) params.set('minMonths', String(filters.minMonths));
  if (filters.maxMonths != null) params.set('maxMonths', String(filters.maxMonths));
  params.set('page', String(page));
  params.set('limit', '20');
  return params.toString();
}

function dropStaleResponse(requestId: number, currentId: number) {
  return requestId !== currentId;
}

console.assert(dropStaleResponse(1, 2) && !dropStaleResponse(2, 2), 'drop stale response');

export function alternateFilters(filters: BondFilters): BondFilters[] {
  const next: BondFilters[] = [];
  for (const level of [1, 2, 3]) {
    const risks = filters.risks.includes(level)
      ? filters.risks.filter((risk) => risk !== level)
      : [...filters.risks, level].sort((a, b) => a - b);
    next.push({ ...filters, risks });
  }
  const sorts: Array<Pick<BondFilters, 'sort' | 'order'>> = [
    { sort: 'yield', order: 'desc' },
    { sort: 'yield', order: 'asc' },
    { sort: 'maturity', order: 'asc' },
    { sort: 'maturity', order: 'desc' },
  ];
  for (const sort of sorts) {
    if (sort.sort !== filters.sort || sort.order !== filters.order) next.push({ ...filters, ...sort });
  }
  const seen = new Set<string>([filtersKey(filters)]);
  return next.filter((item) => {
    const key = filtersKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const useBondsStore = defineStore('bonds', () => {
  const filters = ref<BondFilters>(readFilters());
  const items = ref<BondDto[]>([]);
  const hasMore = ref(false);
  const loading = ref(false);
  const loadingMore = ref(false);
  const error = ref(false);
  const loadedPage = ref(0);
  let generation = 0;
  // ponytail: session Map, no TTL. Clear it if a single visit caches more than a screen of filter taps.
  const cache = new Map<string, CacheEntry>();

  async function fetchEntry(target: BondFilters, page: number, append: boolean) {
    const id = generation;
    const key = filtersKey(target);
    const pageDto = (await bondsService.fetchPage(toQuery(target, page))) as BondPageDto;
    if (dropStaleResponse(id, generation)) return;
    const prev = append ? cache.get(key) : undefined;
    const entry: CacheEntry = {
      items: prev ? [...prev.items, ...pageDto.items] : pageDto.items,
      page,
      hasMore: pageDto.hasMore,
    };
    cache.set(key, entry);
    return entry;
  }

  async function show(target: BondFilters, page = 1, append = false) {
    const id = ++generation;
    const key = filtersKey(target);
    if (!append) {
      loadingMore.value = false;
      const hit = cache.get(key);
      if (hit) {
        items.value = hit.items;
        hasMore.value = hit.hasMore;
        loadedPage.value = hit.page;
        error.value = false;
        loading.value = false;
        return;
      }
      loading.value = true;
      items.value = [];
    } else {
      loadingMore.value = true;
    }
    error.value = false;
    try {
      const entry = await fetchEntry(target, page, append);
      if (dropStaleResponse(id, generation) || !entry) return;
      items.value = entry.items;
      hasMore.value = entry.hasMore;
      loadedPage.value = entry.page;
    } catch {
      if (dropStaleResponse(id, generation)) return;
      error.value = true;
    } finally {
      if (!dropStaleResponse(id, generation)) {
        loading.value = false;
        loadingMore.value = false;
      }
    }
  }

  function persist(next: BondFilters) {
    filters.value = next;
    localStorage.setItem(FILTER_KEY, JSON.stringify(next));
  }

  function setFilters(next: BondFilters) {
    const normalized = normalizeFilters(next);
    persist(normalized);
    if (rangeInvalid(normalized)) {
      generation += 1;
      items.value = [];
      hasMore.value = false;
      loading.value = false;
      loadingMore.value = false;
      error.value = false;
      return;
    }
    void show(normalized);
  }

  function load() {
    if (rangeInvalid(filters.value)) {
      loadingMore.value = false;
      return;
    }
    void show(filters.value);
  }

  function loadMore() {
    if (loading.value || loadingMore.value || !hasMore.value || error.value || rangeInvalid(filters.value)) return;
    void show(filters.value, loadedPage.value + 1, true);
  }

  function prefetch() {
    const current = filters.value;
    for (const alt of alternateFilters(current)) {
      if (cache.has(filtersKey(alt)) || rangeInvalid(alt)) continue;
      void fetchEntry(alt, 1, false).catch(() => undefined);
    }
  }

  function retry() {
    cache.delete(filtersKey(filters.value));
    void show(filters.value);
  }

  return {
    filters,
    items,
    hasMore,
    loading,
    loadingMore,
    error,
    setFilters,
    load,
    loadMore,
    prefetch,
    retry,
  };
});
