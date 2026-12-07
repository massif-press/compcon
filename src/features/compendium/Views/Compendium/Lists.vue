<template>
  <v-container :class="mobile ? '' : 'px-12'">
    <v-expansion-panels>
      <v-expansion-panel
        v-for="l in lists"
        :key="l.name"
      >
        <v-expansion-panel-title class="heading h3 text-accent">
          {{ l.name }}
        </v-expansion-panel-title>
        <v-expansion-panel-text v-if="l.type === 'string'">
          <v-card
            v-for="(s, sIdx) in l.data"
            :key="`list-item-${sIdx}`"
            v-html-safe="s"
            variant="outlined"
            style="border-color: rgb(var(--v-theme-subtle))"
            class="pa-3 ma-4"
          />
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </v-container>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { CompendiumStore } from '@/stores'
  import { useDisplay } from 'vuetify'
  import { useI18n } from 'vue-i18n'

  const i18n = useI18n()

  const { smAndDown: mobile, xs: portrait } = useDisplay()

  const lists = computed(() => {
    const out = [] as { name: string; data: any[]; type: string }[]
    const lists = CompendiumStore().Lists
    for (const t in lists) {
      if (Object.hasOwn(lists, t) && lists[t].length > 0)
        out.push({
          name: t === 'quirks' ? i18n.t('pm.cloneBlock.cloneQuirks') : t.replace(/_/g, ' '),
          data: lists[t],
          type: typeof lists[t][0],
        })
    }

    return out
  })
</script>
