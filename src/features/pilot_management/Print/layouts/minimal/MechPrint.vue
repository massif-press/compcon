<template>
  <div class="text-black px-2 mt-4">
    <v-row
      dense
      class="pb-1"
    >
      <v-col
        v-if="blank"
        class="mb-1 mt-n2"
      >
        <blank-line :height="30" />
      </v-col>
      <v-col
        v-else
        cols="auto"
      >
        <div
          class="text-overline text-primary mb-2"
          style="line-height: 0"
        >
          {{ mech.Frame.Source }} {{ mech.Frame.Name }}
        </div>
        <div class="heading h3">{{ mech.Name }}</div>
      </v-col>
      <v-col
        cols="auto"
        class="ml-auto mr-2 text-center caption"
      >
        <span
          class="text-overline text-primary mb-2"
          style="line-height: 0"
        >
          {{ $t('common.overcharge') }}:
        </span>
        <span class="px-1">
          [+1
          <v-icon
            size="small"
            color="red"
            icon="mdi-fire"
          />
          ]
        </span>
        <span class="px-1">
          [{{ $t('pm.print.1d3') }}
          <v-icon
            size="small"
            color="red"
            icon="mdi-fire"
          />
          ]
        </span>
        <span class="px-1">
          [{{ $t('pm.print.1d6') }}
          <v-icon
            size="small"
            color="red"
            icon="mdi-fire"
          />
          ]
        </span>
        <span class="px-1">
          [{{ $t('pm.print.1d64') }}
          <v-icon
            size="small"
            color="red"
            icon="mdi-fire"
          />
          ]
        </span>
      </v-col>
    </v-row>

    <v-row
      dense
      justify="space-between"
      align="center"
      class="mt-n4"
    >
      <v-col cols="auto">
        <b>
          <span class="text-uppercase">{{ $t('stats.hull') }}</span>
          :
        </b>
        <blank-line
          v-if="blank"
          class="d-inline-block mb-n1"
          :height="20"
          :width="30"
        />
        <b v-else>{{ mech.Hull }}</b>
      </v-col>
      <v-col cols="auto">
        <b>{{ $t('stats.agi') }}:</b>
        <blank-line
          v-if="blank"
          class="d-inline-block mb-n1"
          :height="20"
          :width="30"
        />
        <b v-else>{{ mech.Agi }}</b>
      </v-col>
      <v-col cols="auto">
        <b>
          <span class="text-uppercase">{{ $t('pm.link.sys') }}</span>
          :
        </b>
        <blank-line
          v-if="blank"
          class="d-inline-block mb-n1"
          :height="20"
          :width="30"
        />
        <b v-else>{{ mech.Sys }}</b>
      </v-col>
      <v-col cols="auto">
        <b>
          <span class="text-uppercase">{{ $t('pm.link.eng') }}</span>
          :
        </b>
        <blank-line
          v-if="blank"
          class="d-inline-block mb-n1"
          :height="20"
          :width="30"
        />
        <b v-else>{{ mech.Eng }}</b>
      </v-col>
      <v-col cols="auto">
        <b>
          <span class="text-uppercase">{{ $t('stats.size') }}</span>
          :
        </b>
        <blank-line
          v-if="blank"
          class="d-inline-block mb-n1"
          :height="20"
          :width="30"
        />
        <b v-else>{{ mech.Size }}</b>
      </v-col>

      <v-spacer />

      <v-col
        class="text-center"
        cols="auto"
      >
        <div>
          {{ $t('active.trackable.corePower') }}:
          <v-icon
            icon="mdi-checkbox-blank-outline"
            class="mt-n1"
          />
        </div>
      </v-col>

      <v-col
        class="text-center"
        cols="auto"
      >
        <div>
          {{ $t('common.repairs') }}:
          <blank-line
            :width="40"
            :height="20"
            class="d-inline-block"
          />
          <span
            class="d-inline-block mx-1"
            style="font-size: 24px; line-height: 0"
          >
            /
          </span>
          <blank-line
            v-if="blank"
            :width="40"
            :height="20"
            class="d-inline-block"
          />
          <span v-else>{{ mech.RepairCapacity }}</span>
        </div>
      </v-col>
    </v-row>

    <v-row
      dense
      justify="space-around"
    >
      <v-col
        cols="auto"
        class="text-center"
      >
        <div
          style="line-height: 0"
          class="text-overline text-primary mb-2"
        >
          {{ $t('stats.structure') }}
        </div>
        <div>
          <div class="d-inline-block">
            <blank-line
              :height="20"
              :width="40"
            />
          </div>
          <span
            class="d-inline-block mx-1"
            style="font-size: 24px; line-height: 0"
          >
            /
          </span>

          <blank-line
            v-if="blank"
            :width="40"
            :height="20"
            class="d-inline-block"
          />
          <div
            v-else
            class="d-inline-block flavor-text font-weight-bold"
            v-text="`${mech.MaxStructure}`"
          />
        </div>
      </v-col>

      <v-col cols="auto">
        <v-row
          dense
          justify="center"
        >
          <v-col
            cols="auto"
            class="text-center"
          >
            <div
              style="line-height: 0"
              class="text-overline text-primary mb-2"
            >
              {{ $t('stats.hp') }}
            </div>
            <div>
              <div class="d-inline-block">
                <blank-line
                  :height="20"
                  :width="40"
                />
              </div>
              <span
                class="d-inline-block mx-1"
                style="font-size: 24px; line-height: 0"
              >
                /
              </span>

              <blank-line
                v-if="blank"
                :width="40"
                :height="20"
                class="d-inline-block"
              />
              <div
                v-else
                class="d-inline-block flavor-text font-weight-bold"
                v-text="`${mech.MaxHP}`"
              />
            </div>
          </v-col>
        </v-row>
      </v-col>

      <v-col
        v-if="mech.Armor"
        cols="auto"
        class="text-center"
      >
        <div
          style="line-height: 0"
          class="text-overline text-primary mb-1"
        >
          {{ $t('stats.armor') }}
        </div>

        <blank-line
          v-if="blank"
          :width="40"
          :height="20"
          class="d-inline-block mt-1"
        />
        <div
          v-else
          class="heading h3 text-primary"
        >
          <v-icon
            size="18"
            class="mt-n1 mr-n1"
            style="opacity: 0.6"
          >
            mdi-shield-outline
          </v-icon>
          {{ mech.Armor }}
        </div>
      </v-col>

      <v-col
        cols="auto"
        class="text-center"
      >
        <div
          style="line-height: 0"
          class="text-overline text-primary mb-2"
        >
          {{ $t('common.overshield') }}
        </div>
        <div class="d-inline-block">
          <blank-line
            :height="20"
            :width="40"
          />
        </div>
      </v-col>

      <v-col
        cols="auto"
        class="text-center"
      >
        <div
          style="line-height: 0"
          class="text-overline text-primary mb-2"
        >
          {{ $t('stats.stress') }}
        </div>
        <div class="d-inline-block">
          <blank-line
            :height="20"
            :width="40"
          />
        </div>
        <span
          class="d-inline-block mx-1"
          style="font-size: 24px; line-height: 0"
        >
          /
        </span>

        <blank-line
          v-if="blank"
          :width="40"
          :height="20"
          class="d-inline-block"
        />
        <div
          v-else
          class="d-inline-block flavor-text font-weight-bold"
          v-text="`${mech.MaxStress}`"
        />
      </v-col>

      <v-col
        :cols="'auto'"
        class="text-center"
      >
        <div
          style="line-height: 0"
          class="text-overline text-primary mb-2"
        >
          <span class="text-uppercase">{{ $t('enums.damageType.heat') }}</span>
        </div>
        <div>
          <div class="d-inline-block">
            <blank-line
              :height="20"
              :width="40"
            />
          </div>
          <span
            class="d-inline-block mx-1"
            style="font-size: 24px; line-height: 0"
          >
            /
          </span>

          <blank-line
            v-if="blank"
            :width="40"
            :height="20"
            class="d-inline-block"
          />
          <div
            v-else
            class="d-inline-block flavor-text font-weight-bold"
            v-text="`${mech.HeatCapacity}`"
          />
        </div>
      </v-col>
    </v-row>

    <v-row dense>
      <v-col :cols="hasMechOption('mechImage') ? (landscape ? 9 : 8) : 12">
        <v-row
          dense
          justify="space-between"
          class="mt-n3 text-uppercase"
        >
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('pm.print.atk') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ signed(mech.AttackBonus) }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('pm.print.techAtk') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ signed(mech.TechAttack) }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              <span class="text-uppercase">{{ $t('common.saveAction') }}</span>
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ mech.SaveTarget }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('stats.speed') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ mech.Speed }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('stats.edef') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ mech.EDefense }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('stats.evasion') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ mech.Evasion }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('stats.sensors') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ mech.SensorRange }}
            </b>
          </v-col>
          <v-col cols="auto">
            <span
              class="text-primary"
              style="font-size: 15px"
            >
              {{ $t('pm.print.limitedSystemShort') }}
            </span>
            <blank-line
              v-if="blank"
              :width="30"
              :height="20"
              class="d-inline-block mb-n1 ml-1"
            />
            <b
              v-else
              class="pl-1"
            >
              {{ signed(mech.LimitedBonus) }}
            </b>
          </v-col>
        </v-row>

        <div class="text-overline mb-n3 text-primary">{{ $t('active.roster.frameTraits') }}</div>
        <v-row
          v-if="blank"
          dense
        >
          <v-col
            v-for="n in 4"
            :key="`trait-${n}`"
            cols="6"
          >
            <blank-line :height="landscape ? (hasMechOption('mechImage') ? 80 : 40) : 64" />
          </v-col>
        </v-row>
        <v-row
          v-else
          dense
          justify="space-between"
          class="caption mt-n1"
        >
          <v-col
            v-for="t in mech.Frame.Traits"
            :key="t.Name"
            :cols="traitCols(t)"
            class="no-print-break"
          >
            <fieldset>
              <legend class="heading ml-1 px-2">{{ t.Name }}</legend>
              <p v-html-safe="t.Description" />
              <print-action
                :compact="true"
                :actions="t.Actions"
              />
              <print-deployable
                :compact="true"
                :deployables="t.Deployables"
              />
            </fieldset>
          </v-col>
        </v-row>

        <div class="text-overline mb-n1 text-primary mt-n1">
          {{ $t('active.roster.coreSystem') }}
        </div>
        <div
          v-if="blank"
          dense
          class=""
        >
          <blank-line :height="landscape ? (hasMechOption('mechImage') ? 92 : 40) : 64" />
        </div>
        <fieldset
          v-else
          class="mt-n2"
          style="height: fit-content"
        >
          <legend class="caption font-weight-bold ml-1 px-2">
            {{ mech.Frame.CoreSystem.Name }}
          </legend>
          <div v-if="mech.Frame.CoreSystem.HasPassive">
            <span class="heading ml-4">
              {{
                mech.Frame.CoreSystem.PassiveName
                  ? $t('pm.print.corePassiveNamed', { name: mech.Frame.CoreSystem.PassiveName })
                  : $t('pm.print.corePassive')
              }}
            </span>
            <p
              v-if="mech.Frame.CoreSystem.PassiveEffect"
              v-html-safe="mech.Frame.CoreSystem.PassiveEffect"
              class="caption ml-6 mb-1"
            />
            <print-action
              :compact="true"
              :actions="mech.Frame.CoreSystem.PassiveActions"
            />
          </div>
          <template v-if="mech.Frame.CoreSystem.HasActive">
            <div class="heading ml-4">
              {{
                mech.Frame.CoreSystem.ActiveName
                  ? $t('pm.print.coreActiveNamed', { name: mech.Frame.CoreSystem.ActiveName })
                  : $t('pm.print.coreActive')
              }}
            </div>
            <p
              v-if="mech.Frame.CoreSystem.ActiveEffect"
              v-html-safe="mech.Frame.CoreSystem.ActiveEffect"
              class="caption ml-6 mb-1"
            />
            <print-action
              :compact="true"
              :actions="mech.Frame.CoreSystem.ActiveActions"
            />
            <print-deployable
              :compact="true"
              :deployables="mech.Frame.CoreSystem.Deployables"
            />
          </template>

          <div
            v-if="mech.Frame.CoreSystem.Tags.length"
            class="text-right"
          >
            <span
              v-for="t in mech.Frame.CoreSystem.Tags"
              :key="t.ID"
              class="mx-1"
            >
              {{ t.GetName() }}
            </span>
          </div>
        </fieldset>

        <div
          v-if="hasMechOption('mechNotes') && mech.Notes && !blank"
          class="pt-2 no-print-break"
        >
          <div
            class="text-overline text-primary mb-2 mt-3"
            style="line-height: 0"
          >
            {{ $t('common.notes') }}
          </div>
          <div
            v-html-safe="mech.Notes"
            class="mt-2 caption"
          />
        </div>
      </v-col>

      <v-col
        v-if="hasMechOption('mechImage')"
        class="no-print-break"
      >
        <div style="border: 1px solid rgba(0, 0, 0, 0.2); border-radius: 3px">
          <print-img
            v-if="!blank"
            :src="mech.Portrait"
          />
          <div
            v-else
            style="height: 355px"
          />
        </div>
      </v-col>
    </v-row>

    <div
      v-if="hasMechOption('mechNotes') && blank"
      class="pt-3 no-print-break"
    >
      <div
        class="text-overline text-primary mb-2"
        style="line-height: 0"
      >
        {{ $t('common.notes') }}
      </div>
      <div class="">
        <notes
          :rows="5"
          lined
        />
      </div>
    </div>

    <div class="text-overline mb-n3 mt-n1 text-primary">{{ $t('common.loadout') }}</div>

    <div v-if="blank">
      <fieldset
        v-for="n in hasMechOption('extraMountPanel') ? 5 : 4"
        :key="`mount-${n}`"
        class="my-1 pb-1 no-print-break"
      >
        <legend class="caption ml-1 px-2">
          <v-row
            dense
            align="center"
          >
            <v-col cols="auto">
              <blank-line
                :width="160"
                :height="20"
              />
            </v-col>
            <v-col
              cols="auto"
              class="text-primary"
            >
              {{ $t('common.weaponMount') }}
            </v-col>
          </v-row>
        </legend>
        <v-row dense>
          <v-col
            v-for="j in 2"
            :key="`slot-${j}`"
          >
            <v-row dense>
              <v-col>
                <div class="caption text-grey">{{ $t('common.weapon') }}</div>
                <blank-line :height="20" />
              </v-col>
              <v-col cols="2">
                <div class="caption text-grey">
                  <span class="text-uppercase">{{ $t('common.type') }}</span>
                </div>
                <blank-line :height="20" />
              </v-col>
              <v-col cols="2">
                <div class="caption text-grey">{{ $t('stats.range') }}</div>
                <blank-line :height="20" />
              </v-col>
              <v-col cols="2">
                <div class="caption text-grey">{{ $t('common.damage') }}</div>
                <blank-line :height="20" />
              </v-col>
            </v-row>
            <blank-line
              :height="landscape ? 40 : 64"
              class="mt-1"
            />
          </v-col>
        </v-row>
      </fieldset>
    </div>

    <v-row
      v-else
      dense
      class="mb-1"
    >
      <v-col
        v-for="(m, i) in mounts"
        :key="`mount-${i}`"
        style="min-width: 30vw; position: relative"
        class="pa-0 no-print-break"
      >
        <fieldset>
          <legend class="caption ml-1 px-2">{{ m.Name }}</legend>
          <div
            v-if="m.IsLocked"
            class="text-center flavor-text"
          >
            {{ $t('pm.print.mountLocked') }}
            <br />
            <span class="text-overline">// {{ $t('pm.loadout.superheavyWeaponBracing') }} //</span>
          </div>
          <v-row
            v-else
            dense
          >
            <v-col
              v-for="w in m.Weapons.filter(Boolean)"
              :key="w.ID"
              class="px-1 caption"
            >
              <v-row
                dense
                align="center"
              >
                <v-col cols="auto">
                  <b
                    class="caption font-weight-bold"
                    style="line-height: 0"
                  >
                    {{ w.Name }}
                  </b>
                </v-col>
                <v-col>
                  <span
                    class="caption"
                    style="line-height: 0"
                  >
                    {{ $enum('weaponSize', w.Size) }}
                    {{ w.WeaponTypes.map(t => $enum('weaponType', t)).join('/') }}
                  </span>
                </v-col>
                <v-col
                  v-if="w.Uses"
                  cols="auto"
                >
                  <v-icon
                    v-for="n in w.getTotalUses(mech.LimitedBonus)"
                    :key="`use-${n}`"
                    size="small"
                    color="primary"
                  >
                    mdi-hexagon-outline
                  </v-icon>
                </v-col>
              </v-row>

              <div
                v-if="showCollectedEffect(w)"
                class="caption"
              >
                {{ w.Profiles[0].Effect }}
              </div>
              <div
                v-for="(p, index) in w.Profiles"
                :key="`profile-${index}`"
              >
                <div class="caption">
                  <span
                    v-if="w.Profiles.length > 1 && p.Name"
                    class="heading"
                  >
                    {{ p.Name }}:&nbsp;
                  </span>
                  <span
                    v-for="(r, ri) in p.Range"
                    :key="`range-${ri}`"
                  >
                    <v-icon
                      size="15"
                      :icon="r.Icon"
                    />
                    {{ r.Value }}
                  </span>
                  <span
                    v-for="(d, di) in p.Damage"
                    :key="`damage-${di}`"
                  >
                    <v-icon
                      size="20"
                      :icon="d.Icon"
                      :color="d.Color"
                    />
                    {{ d.Value }}
                  </span>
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
                  <print-action
                    :compact="true"
                    :actions="p.Actions"
                  />
                  <print-deployable
                    :compact="true"
                    :deployables="p.Deployables"
                  />
                </div>
                <div
                  class="text-right"
                  style="position: absolute; bottom: 0; right: 0"
                >
                  <v-chip
                    v-for="t in p.Tags"
                    v-show="showTag(t.ID)"
                    :key="t.ID"
                    size="x-small"
                    label
                    variant="outlined"
                    class="mx-1 bg-white"
                  >
                    {{ t.GetName() }}
                  </v-chip>
                </div>
              </div>

              <div
                v-if="w.Mod"
                class="px-2"
              >
                <span class="heading">
                  {{ w.Mod.Name }}
                </span>
                <span class="text-overline">&nbsp;//{{ $t('pm.print.appliedMod') }}</span>
                <br />
                <p
                  v-if="w.Mod.Effect"
                  v-html-safe="w.Mod.Effect"
                  class="caption"
                  print
                />
              </div>
            </v-col>
          </v-row>
        </fieldset>
      </v-col>
    </v-row>

    <v-divider
      v-if="blank"
      class="my-2"
    />
    <v-row
      v-if="blank"
      dense
    >
      <v-col
        v-for="n in hasMechOption('extraSystemSpace') ? 8 : 6"
        :key="`sys-${n}`"
        style="min-width: 20vw"
        class="no-print-break"
      >
        <v-card
          variant="outlined"
          class="pa-1"
          style="border-color: rgba(0, 0, 0, 0.3)"
        >
          <v-row dense>
            <v-col>
              <div class="caption text-grey">{{ $t('enums.systemType.system') }}</div>
              <blank-line :height="20" />
            </v-col>
            <v-col cols="2">
              <div class="caption text-grey">{{ $t('common.uses') }}</div>
              <blank-line :height="20" />
            </v-col>
            <v-col cols="2">
              <div class="caption text-grey">{{ $t('ui.filter.spCost') }}</div>
              <blank-line :height="20" />
            </v-col>
          </v-row>
          <blank-line
            :height="landscape ? 40 : 64"
            class="my-2"
          />
        </v-card>
      </v-col>
    </v-row>

    <v-card
      v-for="s in mech.MechLoadoutController.ActiveLoadout.AllActiveSystems.filter(Boolean)"
      v-else
      :key="s.ID"
      variant="outlined"
      class="px-1 no-print-break"
      :class="s.Tags ? 'pb-1 mb-1' : ''"
      style="position: relative; border-color: rgba(0, 0, 0, 0.2)"
    >
      <v-row
        dense
        class="my-n2"
      >
        <v-col cols="auto">
          <b
            class="text-overline font-weight-bold"
            style="line-height: 0"
          >
            {{ s.Name }}
          </b>
        </v-col>
        <v-col>
          <span
            class="text-overline"
            style="line-height: 0"
          >
            {{ s.Source }} {{ $enum('systemType', s.Type) }}
          </span>
        </v-col>
        <v-col
          v-if="s.Uses"
          cols="auto"
        >
          <v-icon
            v-for="n in s.getTotalUses(mech.LimitedBonus)"
            :key="`use-${n}`"
            size="small"
            color="primary"
          >
            mdi-hexagon-outline
          </v-icon>
        </v-col>
      </v-row>
      <div
        v-if="s.Effect"
        v-html-safe="s.Effect"
        class="caption mb-n1"
      />
      <print-action
        :compact="true"
        :actions="s.Actions"
      />
      <print-deployable
        :compact="true"
        :deployables="s.Deployables"
      />
      <div class="text-right">
        <v-chip
          v-for="t in s.Tags"
          v-show="showTag(t.ID)"
          :key="t.ID"
          size="x-small"
          label
          variant="outlined"
          class="mx-1 bg-white"
        >
          {{ t.GetName() }}
        </v-chip>
      </div>
    </v-card>
  </div>
</template>

<script setup lang="ts">
  import type { PilotPrintOptions } from '@/ui/print/types'
  import type { Mech } from '@/classes/mech/Mech'
  import { computed } from 'vue'
  import PrintAction from '../../components/PrintAction.vue'
  import { traitCols } from '../../traitCols'
  import PrintDeployable from '../../components/PrintDeployable.vue'
  import blankLine from '@/ui/components/print/BlankLine.vue'
  import notes from '@/ui/components/print/BlankNotes.vue'
  import { usePrintOptions } from '../usePrintOptions'

  const props = defineProps<{
    mech: Mech
    options: PilotPrintOptions
  }>()

  const { blank, landscape, hasMechOption, signed, showTag, showCollectedEffect } =
    usePrintOptions(props)

  const mounts = computed(() => {
    return props.mech.MechLoadoutController.ActiveLoadout.AllMounts(
      props.mech.MechLoadoutController.ActiveLoadout.HasImprovedArmament,
      props.mech.MechLoadoutController.ActiveLoadout.HasIntegratedWeapon,
      props.mech.MechLoadoutController.ActiveLoadout.HasSuperheavyMounting
    )
  })
</script>
