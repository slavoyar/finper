import messages from '@finper/locales';
import { createI18n } from 'vue-i18n';

function pick(value?: string | null): 'ru' | 'en' | null {
  if (!value) return null;
  const code = value.toLowerCase();
  if (code.startsWith('ru')) return 'ru';
  if (code.startsWith('en')) return 'en';
  return null;
}

function resolveLocale(): 'ru' | 'en' {
  const tg = window.Telegram?.WebApp;
  if (tg?.initData) return pick(tg.initDataUnsafe?.user?.language_code) ?? 'en';
  const query = new URLSearchParams(window.location.search).get('lang');
  return pick(query) ?? pick(navigator.language) ?? 'en';
}

function ruPlural(choice: number) {
  const n = Math.abs(choice);
  const teen = n % 100 > 10 && n % 100 < 20;
  const last = n % 10;
  if (!teen && last === 1) return 1;
  if (!teen && last >= 2 && last <= 4) return 2;
  return 3;
}

const i18n = createI18n({
  legacy: false,
  locale: resolveLocale(),
  fallbackLocale: 'en',
  messages,
  pluralRules: { ru: ruPlural },
});

export default i18n;
