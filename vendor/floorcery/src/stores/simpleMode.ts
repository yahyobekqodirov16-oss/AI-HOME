/** Added for AI HOME: on a phone the editor starts with four named buttons; all tools are one tap away. */
import { computed, ref } from 'vue';
import { setPanelOpen, sidebarState } from './sidebarState.ts';

const KEY = 'ai-home:plan-all-tools';
const allTools = ref(false);
try {
  allTools.value = localStorage.getItem(KEY) === '1';
} catch {}

export const simple = computed(() => sidebarState.narrow && !allTools.value);
export function showAllTools(value: boolean): void {
  allTools.value = value;
  setPanelOpen(null);
  try {
    if (value) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {}
}
