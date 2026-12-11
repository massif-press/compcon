<template>
  <v-card>
    <v-card-title class="heading h2">{{ encounter.Name }}</v-card-title>
    <v-card-subtitle class="text-cc-overline">
      {{ encounter.Environment.Name }} {{ encounter.Sitrep.Name }}
    </v-card-subtitle>
    <v-card-text class="pb-0">
      <div class="text-cc-overline text-disabled">{{ $t('gm.gmNotes') }}</div>
      <cc-rich-text-area
        :model-value="encounter.Note"
        @update:model-value="setNote"
      />
    </v-card-text>
    <v-card-text>
      <div class="text-cc-overline text-disabled">{{ $t('active.gmNotes.encounterClocks') }}</div>
      <cc-clock
        v-for="clock in encounter.NarrativeController.Clocks"
        :key="clock.ID"
        :clock="clock"
        density="compact"
        class="my-1"
        @change="save"
        @delete="deleteClock(clock)"
      />
      <div class="text-right">
        <v-btn
          size="x-small"
          color="primary"
          flat
          tile
          prepend-icon="mdi-plus"
          @click="addClock"
        >
          {{ $t('active.gmNotes.addClock') }}
        </v-btn>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
  import type { Encounter } from '@/classes/encounter/Encounter'
  import type { EncounterInstance } from '@/classes/encounter/EncounterInstance'
  import type { Clock } from '@/classes/narrative/elements/Clock'

  const props = defineProps<{
    encounter: Encounter
    encounterInstance: EncounterInstance
  }>()

  function save() {
    props.encounterInstance.SaveEncounterNotes()
  }

  function setNote(val: string) {
    props.encounter.Note = val
    save()
  }

  function addClock() {
    props.encounter.NarrativeController.AddClock()
    save()
  }

  function deleteClock(clock: Clock) {
    props.encounter.NarrativeController.DeleteClock(clock)
    save()
  }
</script>
