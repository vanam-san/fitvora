import { displayWeight, formatPlain, fromMetres, parseDecimal, toKilograms, toMetres } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

const within = (value: number, max: number) => (value <= max ? value : null)

/** Text for weight and distance fields in the chosen units; the values stay kilograms and metres. */
export function useUnitText() {
  const prefs = useSettingsStore()
  return {
    weight: {
      format: (kg: number) => formatPlain(displayWeight(kg, prefs.settings.weightUnit), prefs.locale),
      parse: (text: string) => {
        const value = parseDecimal(text)
        return value === null ? null : within(toKilograms(value, prefs.settings.weightUnit), 2000)
      },
    },
    distance: {
      format: (m: number) => formatPlain(fromMetres(m, prefs.settings.distanceUnit), prefs.locale),
      parse: (text: string) => {
        const value = parseDecimal(text)
        return value === null ? null : within(toMetres(value, prefs.settings.distanceUnit), 1_000_000)
      },
    },
  }
}
