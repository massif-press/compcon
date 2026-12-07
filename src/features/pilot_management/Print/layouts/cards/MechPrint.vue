<template>
  <card>
    <v-row
      dense
      align="center"
      class="mb-1"
    >
      <v-col><v-divider /></v-col>
      <v-col
        cols="auto"
        class="text-center heading"
        style="line-height: 10px"
      >
        {{ mech.Name }}
      </v-col>
      <v-col><v-divider /></v-col>
    </v-row>
    <div
      :style="`background-image: url('${mech.Portrait}');  background-position: top ${mech.Frame.YPosition}% left 0`"
      style="height: 80px; width: 100%; background-size: cover; position: relative"
      class="mt-n1"
    >
      <v-icon
        color="primary"
        size="x-large"
        :icon="mech.Frame.SizeIcon"
        style="position: absolute; bottom: 0; right: -4px"
      />
    </div>

    <v-divider class="my-1" />
    <div
      dense
      class="caption font-weight-bold"
      style="font-size: 15px"
    >
      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('common.attackBonus') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ signed(mech.AttackBonus) }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('stats.techAttack') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ signed(mech.TechAttack) }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">
          <span class="text-uppercase">{{ $t('common.saveAction') }}</span>
        </v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ mech.SaveTarget }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('stats.speed') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ mech.Speed }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('stats.edefense') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ mech.EDefense }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('stats.evasion') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ mech.Evasion }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('common.sensorRange') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ mech.SensorRange }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('common.limitedBonus') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ signed(mech.LimitedBonus) }}
        </v-col>
      </v-row>

      <v-row
        dense
        align="center"
        class="my-n1"
      >
        <v-col cols="auto">{{ $t('common.systemPoints') }}</v-col>
        <v-col><v-divider /></v-col>
        <v-col
          cols="auto"
          class="text-primary"
        >
          {{ mech.MaxSP }}
        </v-col>
      </v-row>
    </div>

    <v-divider class="mt-2 mb-1" />

    <v-row
      justify="space-around"
      align="center"
    >
      <v-col
        cols="auto"
        class="text-center"
      >
        <span class="font-weight-bold overline text-primary">{{ $t('common.haseHullShort') }}</span>
        <cc-slashes />
        <span
          class="heading"
          v-text="mech.Hull"
        />
      </v-col>
      <v-col
        cols="auto"
        class="text-center"
      >
        <span class="font-weight-bold overline text-primary">
          {{ $t('common.haseAgilityShort') }}
        </span>
        <cc-slashes />
        <span
          class="heading"
          v-text="mech.Agi"
        />
      </v-col>
      <v-col
        cols="auto"
        class="text-center"
      >
        <span class="font-weight-bold overline text-primary">
          {{ $t('common.haseSystemsShort') }}
        </span>
        <cc-slashes />
        <span
          class="heading"
          v-text="mech.Sys"
        />
      </v-col>
      <v-col
        cols="auto"
        class="text-center"
      >
        <span class="font-weight-bold overline text-primary">
          {{ $t('common.haseEngineeringShort') }}
        </span>
        <cc-slashes />
        <span
          class="heading"
          v-text="mech.Eng"
        />
      </v-col>
    </v-row>
  </card>

  <card>
    <v-row
      dense
      align="center"
      class="mb-1"
    >
      <v-col><v-divider /></v-col>
      <v-col
        cols="auto"
        class="text-center heading"
        style="line-height: 10px"
      >
        {{ mech.Name }}
      </v-col>
      <v-col><v-divider /></v-col>
    </v-row>

    <div
      class="caption text-center text-primary mt-n1"
      style="letter-spacing: 5px; font-size: 10px"
    >
      {{ $t('active.roster.frameTraits') }}
    </div>
    <v-divider />
    <div
      v-for="t in mech.Frame.Traits"
      :key="t.Name"
      class="caption"
    >
      <div class="heading">{{ t.Name }}</div>
      <div v-html-safe="t.Description" />
    </div>

    <div class="mt-auto pt-2">
      <div
        class="caption text-center text-primary mt-2"
        style="letter-spacing: 5px; font-size: 10px"
      >
        {{ $t('active.roster.coreSystem') }}
      </div>

      <v-card
        class="caption pa-1"
        variant="tonal"
      >
        <div class="font-weight-bold text-center">
          {{ mech.Frame.CoreSystem.Name }}
        </div>
        <v-divider class="my-1" />
        <div v-if="mech.Frame.CoreSystem.HasPassive">
          <span class="font-weight-bold">
            {{
              mech.Frame.CoreSystem.PassiveName
                ? $t('pm.print.corePassiveNamed', { name: mech.Frame.CoreSystem.PassiveName })
                : $t('pm.print.corePassive')
            }}
          </span>
          <div
            v-if="mech.Frame.CoreSystem.PassiveEffect"
            v-html-safe="mech.Frame.CoreSystem.PassiveEffect"
            class="caption"
          />
        </div>
        <template v-if="mech.Frame.CoreSystem.HasActive">
          <div class="font-weight-bold">
            {{
              mech.Frame.CoreSystem.ActiveName
                ? $t('pm.print.coreActiveNamed', { name: mech.Frame.CoreSystem.ActiveName })
                : $t('pm.print.coreActive')
            }}
          </div>
          <div
            v-if="mech.Frame.CoreSystem.ActiveEffect"
            v-html-safe="mech.Frame.CoreSystem.ActiveEffect"
            class="caption"
          />
        </template>
      </v-card>
    </div>
  </card>

  <card>
    <v-row
      dense
      align="center"
      class="mb-1"
    >
      <v-col><v-divider /></v-col>
      <v-col
        cols="auto"
        class="text-center heading"
        style="line-height: 10px"
      >
        {{ mech.Name }}
      </v-col>
      <v-col><v-divider /></v-col>
    </v-row>

    <fieldset class="pb-1">
      <legend class="font-weight-bold caption text-primary px-2 text-center">
        {{ $t('stats.hp') }}
        <span class="text-black caption">{{ $t('pm.print.maxCount', { n: mech.MaxHP }) }}</span>
        <cc-slashes />
        <span class="text-primary caption pl-1">{{ mech.Armor }} {{ $t('stats.armor') }}</span>
      </legend>
      <div>
        <blank-line :height="40" />
      </div>
      <v-row
        dense
        align="center"
        class="my-n2"
      >
        <v-col cols="auto">
          <span class="text-primary caption">{{ $t('stats.structure') }}</span>
        </v-col>
        <v-col><v-divider /></v-col>
        <v-col cols="auto">
          <v-icon
            v-for="n in mech.MaxStructure"
            :key="`struct-${n}`"
            icon="mdi-hexagon-outline"
            size="x-small"
            color="primary"
          />
        </v-col>
      </v-row>
    </fieldset>

    <fieldset class="pb-1">
      <legend class="font-weight-bold caption text-red px-2 text-center">
        <span class="text-uppercase">{{ $t('enums.damageType.heat') }}</span>
        <span class="text-black caption">
          {{ $t('pm.print.capacityCount', { n: mech.HeatCapacity }) }}
        </span>
      </legend>
      <div>
        <blank-line :height="40" />
      </div>
      <v-row
        dense
        align="center"
        class="my-n2"
      >
        <v-col cols="auto">
          <span class="text-red caption">{{ $t('stats.stress') }}</span>
        </v-col>
        <v-col><v-divider /></v-col>
        <v-col cols="auto">
          <v-icon
            v-for="n in mech.MaxStress"
            :key="`stress-${n}`"
            icon="mdi-hexagon-outline"
            size="x-small"
            color="heat"
          />
        </v-col>
      </v-row>
    </fieldset>

    <fieldset class="pb-1">
      <legend class="font-weight-bold caption px-2 text-center">
        {{ $t('common.repairs') }}
        <span class="caption">{{ $t('pm.print.capacityCount', { n: mech.RepairCapacity }) }}</span>
      </legend>
      <div class="pb-1">
        <blank-line :height="40" />
      </div>
    </fieldset>

    <v-row dense>
      <v-col cols="8">
        <fieldset>
          <legend class="font-weight-bold text-primary caption px-2 text-center">
            {{ $t('common.overshield') }}
          </legend>
          <div class="pb-1">
            <blank-line :height="40" />
          </div>
        </fieldset>
      </v-col>
      <v-col>
        <fieldset>
          <legend class="font-weight-bold text-primary caption px-2 text-center">
            <span class="text-uppercase">{{ $t('common.coreSystem') }}</span>
          </legend>
          <div class="pb-1">
            <blank-line :height="40" />
          </div>
        </fieldset>
      </v-col>
    </v-row>

    <v-divider class="mt-2 mb-1" />

    <div class="text-center caption">
      <v-icon
        icon="cc:overcharge"
        size="20"
        color="overcharge"
      />
      <v-chip
        size="20"
        variant="outlined"
        color="red"
        class="ml-1"
      >
        &nbsp;+1
        <v-icon
          size="x-small"
          icon="mdi-fire"
        />
      </v-chip>
      <v-chip
        size="20"
        variant="outlined"
        color="red"
        class="ml-1"
      >
        &nbsp;{{ $t('pm.print.1d3') }}
        <v-icon
          size="x-small"
          icon="mdi-fire"
        />
      </v-chip>
      <v-chip
        size="20"
        variant="outlined"
        color="red"
        class="ml-1"
      >
        &nbsp;{{ $t('pm.print.1d6') }}
        <v-icon
          size="x-small"
          icon="mdi-fire"
        />
      </v-chip>
      <v-chip
        size="20"
        variant="outlined"
        color="red"
        class="ml-1"
      >
        &nbsp;{{ $t('pm.print.1d64') }}
        <v-icon
          size="x-small"
          icon="mdi-fire"
        />
      </v-chip>
    </div>
  </card>

  <card
    v-for="(m, i) in mounts.filter(x => !x.IsLocked)"
    :key="`mount-${i}`"
  >
    <div
      class="caption text-center mt-n1"
      style="letter-spacing: 6px; font-size: 10px"
    >
      {{ $t('pm.print.mechWeaponMount') }}
    </div>
    <v-row
      dense
      align="center"
      class="my-n2"
    >
      <v-col><v-divider /></v-col>
      <v-col cols="auto">
        <span
          class="text-center heading caption"
          v-text="m.Name"
        />
      </v-col>
    </v-row>
    <v-card
      v-for="w in m.Weapons.filter(Boolean)"
      :key="w.ID"
      class="px-1 mb-2"
      variant="outlined"
      style="border-color: dimgrey"
    >
      <v-row
        dense
        align="center"
      >
        <v-col cols="auto">
          <v-icon
            icon="cc:weapon"
            size="x-small"
          />
        </v-col>
        <v-col cols="auto">
          <b
            class="heading caption"
            style="line-height: 0"
          >
            {{ w.Name }}
          </b>
        </v-col>
        <v-col
          cols="auto"
          class="ml-auto"
        >
          <span
            class="caption"
            style="line-height: 0"
          >
            {{ $enum('weaponSize', w.Size) }}
            {{ w.WeaponTypes.map(t => $enum('weaponType', t)).join('/') }}
          </span>
        </v-col>
      </v-row>
      <v-row
        v-if="w.Uses"
        justify="space-around"
      >
        <v-col
          v-for="n in w.getTotalUses(mech.LimitedBonus)"
          :key="`use-${n}`"
          cols="auto"
        >
          <v-icon
            size="small"
            color="primary"
          >
            mdi-hexagon-outline
          </v-icon>
        </v-col>
      </v-row>
      <v-divider />
      <div>
        <div
          v-if="showCollectedEffect(w)"
          class="caption mb-2"
        >
          {{ w.Profiles[0].Effect }}
        </div>
        <div
          v-for="(p, index) in w.Profiles"
          :key="`profile-${index}`"
        >
          <div
            class="flavor-text text-black"
            style="font-size: 12px"
          >
            <span
              v-if="w.Profiles.length > 1 && p.Name"
              class="heading"
            >
              {{ p.Name }}:&nbsp;
            </span>
            <b
              v-for="(r, ri) in p.Range"
              :key="`range-${ri}`"
              class="px-1"
            >
              <v-icon
                class="mt-n1"
                :icon="r.Icon"
              />
              {{ r.Value }}
            </b>
            <span
              v-if="p.Damage && p.Damage.length"
              class="pl-2 pr-1"
            >
              <cc-slashes />
            </span>
            <b
              v-for="(d, di) in p.Damage"
              :key="`damage-${di}`"
            >
              <v-icon
                class="mr-n2"
                :icon="d.Icon"
                :color="d.Color"
              />
              {{ d.Value }}
            </b>
            <div
              v-if="p.Effect && !showCollectedEffect(w)"
              class="caption"
            >
              {{ p.Effect }}
            </div>
            <div
              v-if="p.OnMiss"
              class="caption"
            >
              <b>{{ $t('pm.print.onMiss') }}:</b>
              {{ p.OnMiss.Detail }}
            </div>
            <div
              v-if="p.OnAttack"
              class="caption"
            >
              <b>{{ $t('pm.print.onAttack') }}:</b>
              {{ p.OnAttack.Detail }}
            </div>
            <div
              v-if="p.OnHit"
              class="caption"
            >
              <b>{{ $t('pm.print.onHit') }}:</b>
              {{ p.OnHit.Detail }}
            </div>
            <div
              v-if="p.OnCrit"
              class="caption"
            >
              <b>{{ $t('pm.print.onCrit') }}:</b>
              {{ p.OnCrit.Detail }}
            </div>
          </div>
          <tag-block
            :tags="p.Tags"
            :options="options"
            block
          />
        </div>

        <v-card
          v-if="w.Mod"
          variant="tonal"
          color="mod"
          class="pa-1 ma-1"
        >
          <div class="text-black">
            <div class="heading caption">
              <v-icon
                icon="cc:weaponmod"
                size="large"
                class="mt-n1"
              />
              {{ w.Mod.Name }}
            </div>
            <div
              class="caption"
              v-text="w.Mod.Effect"
            />
          </div>
        </v-card>
      </div>
    </v-card>
  </card>

  <card
    v-for="s in mech.MechLoadoutController.ActiveLoadout.Systems.filter(Boolean)"
    :key="s.ID"
  >
    <div
      class="caption text-center mt-n1"
      style="letter-spacing: 11px; font-size: 10px"
    >
      {{ $t('pm.print.mechSystem') }}
    </div>
    <v-row
      dense
      align="center"
    >
      <v-col cols="auto">
        <v-icon
          icon="cc:system"
          size="x-small"
        />
      </v-col>
      <v-col cols="auto">
        <b class="heading caption">{{ s.Name }}</b>
      </v-col>
      <v-col><v-divider /></v-col>
    </v-row>

    <v-row
      dense
      align="center"
      class="mt-n4"
    >
      <v-col cols="auto">
        <i class="caption">{{ $enum('systemType', s.Type) }}</i>
      </v-col>
      <v-col
        v-if="s.Uses"
        cols="auto"
        class="ml-auto"
      >
        <v-icon
          v-for="n in s.getTotalUses(mech.LimitedBonus)"
          :key="`use-${n}`"
          size="15"
          color="primary"
        >
          mdi-hexagon-outline
        </v-icon>
      </v-col>
    </v-row>

    <div
      v-html-safe="s.Effect"
      class="caption"
    />

    <v-card
      v-for="action in s.Actions"
      :key="action.ID"
      variant="text"
      class="my-1 px-1 text-caption"
    >
      {{ $t('pm.print.gain') }}
      <v-chip
        label
        tile
        size="small"
      >
        <v-icon
          :icon="action.Icon"
          :color="action.Color"
          start
        />
        <b>{{ action.Name }}</b>
      </v-chip>
    </v-card>

    <v-card
      v-for="(deployable, i) in s.Deployables"
      :key="`deployable-${i}`"
      variant="text"
      class="my-1 px-1 text-caption"
    >
      {{ $t('pm.print.gain') }}
      <v-chip
        label
        tile
        size="small"
      >
        <v-icon
          icon="cc:drone"
          color="primary"
          start
        />
        <b>{{ deployable.Name }}</b>
      </v-chip>
    </v-card>
    <tag-block
      :tags="s.Tags"
      :options="options"
      mech
    />
  </card>

  <action-card
    v-for="a in allActions"
    :key="a.ID"
    :action="a"
    :header="$t('common.mech')"
  />
  <deployable-card
    v-for="(d, i) in allDeployables"
    :key="`deployable-all-${i}`"
    :deployable="d"
    :header="$t('common.mech')"
  />
</template>

<script setup lang="ts">
  import type { PilotPrintOptions } from '@/ui/print/types'
  import type { Mech } from '@/classes/mech/Mech'
  import { computed } from 'vue'
  import card from './components/PrintCard.vue'
  import ActionCard from './components/ActionCard.vue'
  import DeployableCard from './components/DeployableCard.vue'
  import blankLine from '@/ui/components/print/BlankLine.vue'
  import tagBlock from './components/TagBlock.vue'

  const props = defineProps<{
    mech: Mech
    options: PilotPrintOptions
  }>()

  const mounts = computed(() => {
    return props.mech.MechLoadoutController.ActiveLoadout.AllMounts(
      props.mech.MechLoadoutController.ActiveLoadout.HasImprovedArmament,
      props.mech.MechLoadoutController.ActiveLoadout.HasIntegratedWeapon,
      props.mech.MechLoadoutController.ActiveLoadout.HasSuperheavyMounting
    )
  })
  const allActions = computed(() => {
    return props.mech.FeatureController.Actions
  })
  const allDeployables = computed(() => {
    return props.mech.FeatureController.Deployables
  })

  function signed(val: number) {
    return val > -1 ? `+${val}` : `${val}`
  }
  function showCollectedEffect(w) {
    if (!w.Profiles[0].Effect) return false
    return w.Profiles.every(x => x.Effect === w.Profiles[0].Effect)
  }
</script>
