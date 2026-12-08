<script setup lang="ts">
import type { WallPlan } from '../core/types'

defineProps<{ wall: WallPlan }>()

function tailShort(category: WallPlan['categories'][number]) {
  if (category.guaranteeIn > 0) return `保底 +${category.guaranteeIn}（${category.transferCounterpart} 转入）`
  if (category.guaranteeOut > 0) return `LR 余格第 ${category.tailRank ?? '—'} 位补入后，保底转出 ${category.guaranteeOut} 格`
  if (category.tailAwarded && category.tailRank !== null) return `余数第 ${category.tailRank} 位，补余 +1`
  if (category.count === 0) return '余数不足且未达保底'
  return `余数 ${category.remainderFraction.toFixed(3)} 未补`
}

function segmentStyle(unit: WallPlan['units'][number]) {
  return {
    gridColumn: `${unit.start} / span ${unit.count}`,
    background: `linear-gradient(135deg, ${unit.color} 0%, ${unit.color}cc 100%)`,
  }
}
</script>

<template>
  <section class="panel wall-plan" data-testid="wall-plan" aria-label="六角展墙排样与格号范围">
    <div class="wall-plan-head">
      <h2>24 格六角展墙 · 单元连排方案</h2>
      <StatusPill tone="good">{{ wall.size }} 格铺满 · {{ wall.units.length }} 个单元连续不穿插</StatusPill>
    </div>

    <p class="wall-decision" data-testid="tail-decision">{{ wall.tailDecision }}</p>

    <div class="ruler-scroll">
      <div class="unit-ruler" role="img" aria-label="单元格号范围色带" data-testid="unit-ruler">
        <div v-for="unit in wall.units" :key="unit.name" class="unit-segment"
          :style="segmentStyle(unit)"
          :data-unit="unit.name" :data-range="`${unit.start}-${unit.end}`"
          :data-count="unit.count">
          <strong>{{ unit.name }}</strong>
          <span>格 {{ unit.start }}–{{ unit.end }} · {{ unit.count }} 格</span>
        </div>
        <span v-for="no in wall.size" :key="'axis-' + no" class="axis-no"
          :style="{ gridColumn: String(no) }" aria-hidden="true">{{ no }}</span>
      </div>
    </div>

    <div class="table-scroll wall-table-scroll">
      <table class="wall-table" aria-label="单元格号范围与类目格数">
        <thead>
          <tr>
            <th scope="col">单元（讲解路线顺序）</th>
            <th scope="col">单元格号范围</th>
            <th scope="col">单元格数</th>
            <th scope="col">类目</th>
            <th scope="col">类目格号</th>
            <th scope="col">类目格数</th>
            <th scope="col">全墙理论格数</th>
            <th scope="col">尾数与保底去向</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="unit in wall.units" :key="unit.name">
            <tr v-for="(category, index) in unit.categories" :key="category.id"
              :data-category="category.name" :data-category-range="`${category.start}-${category.end}`"
              :data-category-count="category.count">
              <td v-if="index === 0" class="unit-cell" :rowspan="unit.categories.length" data-testid="unit-range">
                <strong>{{ unit.order + 1 }}. {{ unit.name }}</strong>
                <small>{{ unit.visits }} 人次 · 单元层参照 {{ unit.lrCount }} 格</small>
              </td>
              <td v-if="index === 0" class="mono range-cell" :rowspan="unit.categories.length" data-testid="unit-range-text">
                格 {{ unit.start }}–{{ unit.end }}
              </td>
              <td v-if="index === 0" class="mono count-cell" :rowspan="unit.categories.length">{{ unit.count }}</td>
              <td>
                <span class="cat-name"><i class="cat-dot" :style="{ background: category.color }" aria-hidden="true" />{{ category.name }}</span>
              </td>
              <td class="mono">{{ category.start ? `格 ${category.start}–${category.end}` : '未铺格' }}</td>
              <td class="mono count-cell" data-testid="category-count">{{ category.count }} 格</td>
              <td class="mono">{{ category.quota.toFixed(2) }}</td>
              <td class="tail-note">{{ tailShort(category) }}</td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <details class="tail-ledger" open>
      <summary>尾数到底归到哪一层 · 完整台账（页面与凭证同一份数据）</summary>
      <ul class="ledger-list" data-testid="tail-ledger">
        <li v-for="(row, index) in wall.ledger" :key="index" :data-tone="row.tone">
          <strong>{{ row.label }}</strong><span>{{ row.detail }}</span>
        </li>
      </ul>
    </details>
  </section>
</template>
