package dev.vanam.fitvora

/** Steps to add to an hour. `estimated`: they may be from an earlier hour or day. */
data class Counted(val atMs: Long, val steps: Int, val estimated: Boolean)

/**
 * Turns readings of the phone's step sensor into steps. The sensor reports one number that grows
 * from the last restart of the phone, also while nobody listens. The ledger keeps the last
 * reading, so steps taken while the app was stopped are found at the next one.
 *
 * No Android classes here: `StepLedgerTest` runs on the computer.
 */
class StepLedger(var last: Reading?) {
  /** `boot` tells one run of the phone from the next. */
  data class Reading(val total: Long, val atMs: Long, val boot: Int)

  /** The next reading comes after a time without a listener. */
  private var resumed = true

  /** Returns the steps since the last reading, or null when there are none to count. */
  fun read(reading: Reading, paused: Boolean): Counted? {
    val before = last
    val caughtUp = resumed
    resumed = false
    last = reading
    if (before == null || paused) return null
    // After a restart the sensor begins again at zero.
    val restarted = reading.boot != before.boot || reading.total < before.total
    val steps = if (restarted) reading.total else reading.total - before.total
    if (steps <= 0 || steps > MAX_STEPS) return null
    val estimated = caughtUp && reading.atMs - before.atMs > GAP_MS && steps >= NOTABLE_STEPS
    return Counted(reading.atMs, steps.toInt(), estimated)
  }

  companion object {
    /** Longer than the sensor collects readings before it delivers them. */
    const val GAP_MS = 60L * 60 * 1000
    /** Fewer missed steps than this are not worth a remark. */
    const val NOTABLE_STEPS = 100
    /** More than anyone walks between two readings: a broken sensor. */
    const val MAX_STEPS = 200_000L
  }
}
