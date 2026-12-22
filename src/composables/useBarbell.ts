import { computed } from 'vue'
import { formatPlain } from '@/lib/units'
import { findLoads, groupPlates } from '@/lib/plates'
import { useSettingsStore } from '@/stores/settings'

/** The bar and plates from the settings, in the chosen unit. */
export function useBarbell() {
  const prefs = useSettingsStore()
  const unit = computed(() => prefs.settings.weightUnit)
  const bar = computed(() => prefs.settings.bar[unit.value])
  const plates = computed(() => prefs.settings.plates[unit.value])
  return {
    unit,
    bar,
    plates,
    loads: (target: number) => findLoads(target, bar.value, plates.value),
    /** `2 × 20 + 5`, or `Bar only`. */
    describe: (perSide: number[]) =>
      groupPlates(perSide)
        .map(({ size, count }) => `${count > 1 ? `${count} × ` : ''}${formatPlain(size, prefs.locale)}`)
        .join(' + ') || 'Bar only',
  }
}
