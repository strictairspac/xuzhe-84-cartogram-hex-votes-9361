import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { workspace } from './core/state'

export const useWorkspace = defineStore('workspace', () => {
  const state = shallowRef(workspace.state())
  const pending = ref(workspace.pending())
  workspace.subscribe(() => {
    state.value = workspace.state()
    pending.value = workspace.pending()
  })
  return { state, pending }
})

export { workspace }
