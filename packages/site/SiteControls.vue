<script setup lang="ts">
import { ref } from 'vue'
import { t } from '@/shared/i18n'
import ThemeToggle from './ThemeToggle.vue'
import { locale, toggleLocale } from '@/shared/locale'

const starsAvailable = ref(true)
</script>

<template>
  <div class="site-controls" role="group" :aria-label="t('站点设置')">
    <button
      class="site-theme-toggle site-locale-toggle"
      type="button"
      :aria-label="t(locale === 'zh-CN' ? '切换站点语言为英文' : '切换站点语言为中文')"
      :title="t(locale === 'zh-CN' ? '语言：中文，切换为英文' : '语言：英文，切换为中文')"
      @click="toggleLocale"
    >
      <span aria-hidden="true">{{ locale === 'zh-CN' ? '中' : 'EN' }}</span>
    </button>
    <ThemeToggle />
    <a
      class="site-github-link"
      href="https://github.com/IDuxFE/geo-areas"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="t('访问 GitHub 仓库（新窗口打开）')"
      :title="t('访问 GitHub 仓库（新窗口打开）')"
    >
      <svg
        v-if="!starsAvailable"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          d="M12 .75a11.25 11.25 0 0 0-3.558 21.923c.563.104.768-.244.768-.543 0-.267-.01-.975-.015-1.914-3.13.68-3.791-1.508-3.791-1.508-.512-1.3-1.25-1.646-1.25-1.646-1.023-.7.077-.686.077-.686 1.13.08 1.725 1.16 1.725 1.16 1.006 1.724 2.64 1.226 3.283.938.102-.729.393-1.226.715-1.508-2.499-.284-5.126-1.25-5.126-5.565 0-1.23.44-2.233 1.16-3.02-.116-.285-.503-1.43.11-2.98 0 0 .945-.302 3.094 1.154A10.79 10.79 0 0 1 12 6.177c.956.004 1.918.13 2.817.379 2.148-1.456 3.092-1.154 3.092-1.154.614 1.55.227 2.695.111 2.98.722.787 1.158 1.79 1.158 3.02 0 4.327-2.631 5.278-5.138 5.557.404.35.766 1.042.766 2.1 0 1.517-.014 2.741-.014 3.113 0 .302.203.652.774.542A11.252 11.252 0 0 0 12 .75Z"
        />
      </svg>
      <img
        v-if="starsAvailable"
        class="site-github-stars"
        src="https://img.shields.io/github/stars/IDuxFE/geo-areas?style=social&label=Star"
        alt="GitHub Stars"
        height="20"
        @error="starsAvailable = false"
      />
    </a>
  </div>
</template>
