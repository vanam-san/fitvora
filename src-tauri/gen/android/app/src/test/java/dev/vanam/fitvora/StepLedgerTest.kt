package dev.vanam.fitvora

import dev.vanam.fitvora.StepLedger.Reading
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StepLedgerTest {
  private val hour = 60L * 60 * 1000

  @Test
  fun firstReadingIsOnlyTheStartingPoint() {
    val ledger = StepLedger(null)
    assertNull(ledger.read(Reading(5000, 0, 1), paused = false))
    assertEquals(Counted(1000, 12, false), ledger.read(Reading(5012, 1000, 1), paused = false))
    assertNull(ledger.read(Reading(5012, 2000, 1), paused = false))
  }

  @Test
  fun stepsWhileTheAppWasStoppedAreCaughtUpAndMarked() {
    val ledger = StepLedger(Reading(1000, 0, 1))
    assertEquals(Counted(5 * hour, 3000, true), ledger.read(Reading(4000, 5 * hour, 1), paused = false))
    // Only the first reading after the interruption is an estimate.
    assertEquals(Counted(8 * hour, 500, false), ledger.read(Reading(4500, 8 * hour, 1), paused = false))
  }

  @Test
  fun shortOrSmallInterruptionsNeedNoRemark() {
    assertEquals(false, StepLedger(Reading(0, 0, 1)).read(Reading(900, hour / 2, 1), paused = false)?.estimated)
    assertEquals(false, StepLedger(Reading(0, 0, 1)).read(Reading(20, 9 * hour, 1), paused = false)?.estimated)
  }

  @Test
  fun aRestartBeginsAtZero() {
    val ledger = StepLedger(Reading(9000, 0, 1))
    assertEquals(40, ledger.read(Reading(40, 1000, 2), paused = false)?.steps)
    // More steps than before the restart: only the boot number tells.
    assertEquals(9500, StepLedger(Reading(9000, 0, 1)).read(Reading(9500, 1000, 2), paused = false)?.steps)
    // A phone that does not count its restarts.
    assertEquals(40, StepLedger(Reading(9000, 0, 0)).read(Reading(40, 1000, 0), paused = false)?.steps)
  }

  @Test
  fun pausedStepsAreLeftOut() {
    val ledger = StepLedger(Reading(100, 0, 1))
    assertNull(ledger.read(Reading(700, 1000, 1), paused = true))
    assertEquals(5, ledger.read(Reading(705, 2000, 1), paused = false)?.steps)
  }

  @Test
  fun impossibleJumpsAreDropped() {
    val ledger = StepLedger(Reading(0, 0, 1))
    assertNull(ledger.read(Reading(5_000_000, 1000, 1), paused = false))
    assertEquals(3, ledger.read(Reading(5_000_003, 2000, 1), paused = false)?.steps)
  }
}
