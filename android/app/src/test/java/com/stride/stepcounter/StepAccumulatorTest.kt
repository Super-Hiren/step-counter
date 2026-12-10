package com.stride.stepcounter

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StepAccumulatorTest {

    @Test
    fun firstReadingAnchorsBaselineWithoutAddingBootSteps() {
        val days = mutableMapOf<String, DayRecord>()
        val result = StepAccumulator.processReading(
            days = days,
            baseline = SensorBaseline(),
            currentHardwareSteps = 4321L,
            currentBootCount = 10,
            nowElapsedMs = 5_000L,
            dateKey = "2026-12-09",
        )

        assertEquals(0, result.deltaSteps)
        assertEquals(0L, result.addedActiveMs)
        assertEquals(4321L, result.baseline.baselineHardwareSteps)
        assertEquals(10, result.baseline.savedBootCount)
        assertFalse(result.baseline.pendingRebootReset)
        assertTrue(days.isEmpty())
    }

    @Test
    fun accumulatesSingleAndBatchedStepsAcrossMidnightRollover() {
        val days = mutableMapOf<String, DayRecord>()
        var baseline = StepAccumulator.processReading(
            days = days,
            baseline = SensorBaseline(),
            currentHardwareSteps = 1000L,
            currentBootCount = 3,
            nowElapsedMs = 1_000L,
            dateKey = "2026-12-09",
        ).baseline

        val firstStep = StepAccumulator.processReading(
            days = days,
            baseline = baseline,
            currentHardwareSteps = 1001L,
            currentBootCount = 3,
            nowElapsedMs = 2_000L,
            dateKey = "2026-12-09",
        )
        baseline = firstStep.baseline

        val secondStep = StepAccumulator.processReading(
            days = days,
            baseline = baseline,
            currentHardwareSteps = 1002L,
            currentBootCount = 3,
            nowElapsedMs = 2_600L,
            dateKey = "2026-12-09",
        )
        baseline = secondStep.baseline

        val afterMidnight = StepAccumulator.processReading(
            days = days,
            baseline = baseline,
            currentHardwareSteps = 1012L,
            currentBootCount = 3,
            nowElapsedMs = 12_000L,
            dateKey = "2026-12-10",
        )

        assertEquals(DayRecord(steps = 2, activeMs = 600L), days["2026-12-09"])
        assertEquals(10, afterMidnight.deltaSteps)
        assertEquals(DayRecord(steps = 10, activeMs = 5_500L), days["2026-12-10"])
    }

    @Test
    fun handlesRebootWithPendingFlagBootCountChangeOrLowerSensorValue() {
        val days = mutableMapOf("2026-12-09" to DayRecord(steps = 250, activeMs = 120_000L))

        val afterBootReceiver = StepAccumulator.processReading(
            days = days,
            baseline = SensorBaseline(
                baselineHardwareSteps = -1L,
                savedBootCount = 5,
                pendingRebootReset = true,
            ),
            currentHardwareSteps = 35L,
            currentBootCount = 6,
            nowElapsedMs = 20_000L,
            dateKey = "2026-12-09",
        )
        assertEquals(35, afterBootReceiver.deltaSteps)
        assertEquals(285, days["2026-12-09"]?.steps)
        assertFalse(afterBootReceiver.baseline.pendingRebootReset)

        val missedBootBroadcast = StepAccumulator.processReading(
            days = days,
            baseline = SensorBaseline(
                baselineHardwareSteps = 5000L,
                savedBootCount = 6,
                pendingRebootReset = false,
            ),
            currentHardwareSteps = 12L,
            currentBootCount = 7,
            nowElapsedMs = 30_000L,
            dateKey = "2026-12-09",
        )
        assertEquals(12, missedBootBroadcast.deltaSteps)
        assertEquals(297, days["2026-12-09"]?.steps)
    }

    @Test
    fun validatesDateKeysCorrectly() {
        assertTrue(StepAccumulator.isValidDateKey("2026-12-09"))
        assertFalse(StepAccumulator.isValidDateKey("2026-02-30"))
        assertFalse(StepAccumulator.isValidDateKey("2026-12-9"))
        assertFalse(StepAccumulator.isValidDateKey("invalid"))
    }
}
