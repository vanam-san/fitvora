import { measureText } from '@/lib/body'
import { useSettingsStore } from '@/stores/settings'

/** Text for values with a stored unit, in the chosen units and locale. */
export function useMeasureText() {
  const prefs = useSettingsStore()
  return (unit: string) => measureText(unit, prefs.settings.weightUnit, prefs.locale)
}
