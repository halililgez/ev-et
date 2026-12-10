<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppNav from '@/components/AppNav.vue'
import ToastHost from '@/components/ToastHost.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ItemEditor from '@/components/ItemEditor.vue'
import CategoryEditor from '@/components/CategoryEditor.vue'
import { useUi } from '@/stores/ui'
import { useWorkspace } from '@/stores/workspace'

const route = useRoute()
const ui = useUi()
const ws = useWorkspace()
const showNav = computed(() => !route.meta.bare && ws.loaded)
</script>

<template>
  <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 btn-primary">İçeriğe geç</a>
  <div :class="showNav ? 'md:pl-64' : ''">
    <AppNav v-if="showNav" />
    <main id="main" tabindex="-1" class="outline-none">
      <RouterView v-slot="{ Component, route: r }">
        <Transition name="page">
          <component :is="Component" :key="r.path" />
        </Transition>
      </RouterView>
    </main>
  </div>
  <ItemEditor v-if="ui.itemEditor && ws.loaded" :key="ui.editorKey" />
  <CategoryEditor v-if="ui.categoryEditor && ws.loaded" />
  <ConfirmDialog />
  <ToastHost />
</template>

<style>
.page-enter-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.page-leave-active {
  display: none;
}
.page-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
</style>
