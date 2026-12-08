<script setup lang="ts">
import { useWorkspace, workspace } from '../store'

const app = useWorkspace()
function retry() {
  workspace.retryPending()
}
</script>

<template>
  <div v-if="app.pending" class="save-retry-bar" role="alert" data-testid="save-retry">
    <span>
      <strong>本地保存失败，上次进度已保留。</strong>
      {{ app.pending.reason }}
      点击「重试保存」将原样接回未完成的操作（同一排样与签发引用，不会新增排样）。
    </span>
    <AppButton primary @click="retry">重试保存</AppButton>
  </div>
</template>
