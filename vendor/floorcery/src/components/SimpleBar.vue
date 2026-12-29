<template>
  <nav
    class="simple-bar col-span-full row-start-3 grid border-t border-line bg-paper"
    :aria-label="$t('ui.simple.tools')"
  >
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      :data-simple="item.id"
      :aria-pressed="item.on"
      @click="item.run"
    >
      <AppIcon
        :name="item.icon"
        :size="22"
      />
      {{ $t(item.label) }}
    </button>
  </nav>
</template>
<script setup lang="ts">
/** Added for AI HOME. The buttons press the editor's own controls, so an update of Floorcery keeps them working. */
import { computed, onMounted, onUnmounted, ref } from 'vue';
import AppIcon from './AppIcon.vue';
import { isPanelCollapsed, setPanelOpen } from '../stores/sidebarState.ts';
import { showAllTools } from '../stores/simpleMode.ts';
import { viewState } from '../stores/viewState.ts';

const tool = ref('select');
const mode = ref('orbit');
const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
function pick(name: string): void {
  setPanelOpen(null);
  press(`#tools [data-tool="${tool.value === name ? 'select' : name}"]`);
}
const library = {
  id: 'library',
  icon: 'sofa',
  label: 'ui.simple.furniture',
  run: () => setPanelOpen('left'),
};
const more = { id: 'more', icon: 'more', label: 'ui.simple.all', on: false, run: () => showAllTools(true) };
const items = computed(() => {
  const furniture = { ...library, on: !isPanelCollapsed('left') };
  return viewState.mode === '3d'
    ? [
        furniture,
        {
          id: 'walk',
          icon: 'walk',
          label: 'ui.walk',
          on: mode.value === 'walk',
          run: () => press(`#modes3d [data-mode="${mode.value === 'walk' ? 'orbit' : 'walk'}"]`),
        },
        { id: 'top', icon: 'top-view', label: 'ui.top', on: false, run: () => press('#vTop') },
        more,
      ]
    : [
        furniture,
        {
          id: 'wall',
          icon: 'wall',
          label: 'ui.simple.wall',
          on: tool.value === 'wallDraw',
          run: () => pick('wallDraw'),
        },
        {
          id: 'size',
          icon: 'ruler',
          label: 'ui.simple.size',
          on: false,
          run: () => press('#houseSettings'),
        },
        more,
      ];
});

// The editor marks its chosen tool with the class "on"; it can also change without these buttons.
let observer: MutationObserver | undefined;
function read(): void {
  tool.value = document.querySelector<HTMLElement>('#tools .on')?.dataset.tool ?? 'select';
  mode.value = document.querySelector<HTMLElement>('#modes3d .on')?.dataset.mode ?? 'orbit';
}
onMounted(() => {
  observer = new MutationObserver(read);
  for (const id of ['tools', 'modes3d']) {
    const group = document.getElementById(id);
    if (group) observer.observe(group, { subtree: true, attributeFilter: ['class'] });
  }
  read();
});
onUnmounted(() => observer?.disconnect());
</script>
