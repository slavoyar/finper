import { createRouter, createWebHistory } from 'vue-router';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('@pages/MainPage.vue'), meta: { title: 'bonds.title' } },
    {
      path: '/privacy-policy',
      component: () => import('@pages/LegalPage.vue'),
      meta: { title: 'privacy.title' },
    },
    {
      path: '/terms-of-use',
      component: () => import('@pages/LegalPage.vue'),
      meta: { title: 'terms.title' },
    },
  ],
});
