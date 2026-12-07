<template>
  <v-col
    v-if="event.StatusEvents?.length"
    :cols="cols"
  >
    <div
      v-if="!mobile"
      class="text-cc-overline text-disabled"
    >
      {{ $t('common.status') }}
    </div>
    <div
      v-for="(s, s_idx) in event.StatusEvents"
      :key="`statusEvent_${event.ID}_${s_idx}`"
      no-gutters
    >
      <v-select
        :model-value="s.Skip ? NONE : s.Status"
        :items="statusOptions"
        return-object
        density="compact"
        hide-details
        variant="outlined"
        :item-title="s => s.Name"
        :item-value="s => s.ID"
        flat
        tile
        @update:model-value="select(s, $event)"
      />
      <base-duration-display
        v-if="s.Duration && !s.Skip"
        :duration="s.Duration"
      />
    </div>
  </v-col>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useDisplay } from 'vuetify'
  import { useCompendiumData } from '@/ui/providers'
  import BaseDurationDisplay from './BaseDurationDisplay.vue'
  import { useI18n } from 'vue-i18n'
  import type { StatusEvent } from '@/classes/components/feature/active_effects/effect_events/statusEvent'

  withDefaults(
    defineProps<{
      event: Record<string, any>
      cols?: number | string
    }>(),
    { cols: 'auto' }
  )

  const { t } = useI18n()
  const compendium = useCompendiumData()
  const { mdAndDown: mobile } = useDisplay()
  const NONE = { ID: '__none', Name: t('common.none') }
  const statusOptions = computed(() => [NONE, ...compendium.Statuses])

  function select(s: StatusEvent, value: StatusEvent['Status'] | typeof NONE) {
    s.Skip = value === NONE
    if (!s.Skip) s.Status = value as StatusEvent['Status']
  }
</script>
