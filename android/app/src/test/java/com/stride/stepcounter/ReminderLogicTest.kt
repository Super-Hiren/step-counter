package com.stride.stepcounter

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class ReminderLogicTest {

    @Test
    fun parsesValidReminderTimeAndFallsBackOnInvalid() {
        assertEquals(8 to 30, ReminderLogic.parseReminderTime("08:30"))
        assertEquals(20 to 0, ReminderLogic.parseReminderTime("24:00"))
        assertEquals(20 to 0, ReminderLogic.parseReminderTime(null))
        assertEquals(20 to 0, ReminderLogic.parseReminderTime("bad"))
    }

    @Test
    fun schedulesSameDayWhenTargetIsInFutureAndNextDayWhenPassedOrWithinBuffer() {
        val zone = ZoneId.of("UTC")
        val morning = ZonedDateTime.of(2026, 12, 10, 9, 0, 0, 0, zone)
        val eveningTargetToday = ZonedDateTime.of(2026, 12, 10, 20, 0, 0, 0, zone)
        assertEquals(
            eveningTargetToday.toInstant().toEpochMilli(),
            ReminderLogic.computeNextTriggerMillis(20, 0, morning),
        )

        val lateNight = ZonedDateTime.of(2026, 12, 10, 21, 0, 0, 0, zone)
        val eveningTargetTomorrow = ZonedDateTime.of(2026, 12, 11, 20, 0, 0, 0, zone)
        assertEquals(
            eveningTargetTomorrow.toInstant().toEpochMilli(),
            ReminderLogic.computeNextTriggerMillis(20, 0, lateNight),
        )

        // Early Doze wakeup 5s before 20:00 should still schedule tomorrow when 60s lead buffer is set.
        val justBefore = ZonedDateTime.of(2026, 12, 10, 19, 59, 55, 0, zone)
        assertEquals(
            eveningTargetTomorrow.toInstant().toEpochMilli(),
            ReminderLogic.computeNextTriggerMillis(20, 0, justBefore, minimumLeadMillis = 60_000L),
        )
    }

    @Test
    fun preventsDuplicateGoalNotificationsAndRespectsPermissionsAndSettings() {
        val enabled = NativeSettings(goal = 10000, remindersEnabled = true, reminderTime = "20:00")
        val disabled = enabled.copy(remindersEnabled = false)

        assertTrue(
            ReminderLogic.shouldSendGoalNotification(
                settings = enabled,
                previousSteps = 9995,
                newSteps = 10002,
                goalSentDate = null,
                dateKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendGoalNotification(
                settings = enabled,
                previousSteps = 9995,
                newSteps = 10002,
                goalSentDate = "2026-12-10",
                dateKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendGoalNotification(
                settings = enabled,
                previousSteps = 10000,
                newSteps = 10100,
                goalSentDate = null,
                dateKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendGoalNotification(
                settings = disabled,
                previousSteps = 9995,
                newSteps = 10002,
                goalSentDate = null,
                dateKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendGoalNotification(
                settings = enabled,
                previousSteps = 9995,
                newSteps = 10002,
                goalSentDate = null,
                dateKey = "2026-12-10",
                hasPermission = false,
            ),
        )
    }

    @Test
    fun gatesDailyCheckInByEnabledPermissionDuplicateAndGoalCompletion() {
        val settings = NativeSettings(goal = 10000, remindersEnabled = true, reminderTime = "20:00")
        assertTrue(
            ReminderLogic.shouldSendDailyCheckIn(
                settings = settings,
                todaySteps = 6200,
                reminderSentDate = null,
                todayKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendDailyCheckIn(
                settings = settings,
                todaySteps = 10000,
                reminderSentDate = null,
                todayKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendDailyCheckIn(
                settings = settings,
                todaySteps = 6200,
                reminderSentDate = "2026-12-10",
                todayKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendDailyCheckIn(
                settings = settings.copy(remindersEnabled = false),
                todaySteps = 6200,
                reminderSentDate = null,
                todayKey = "2026-12-10",
                hasPermission = true,
            ),
        )
        assertFalse(
            ReminderLogic.shouldSendDailyCheckIn(
                settings = settings,
                todaySteps = 6200,
                reminderSentDate = null,
                todayKey = "2026-12-10",
                hasPermission = false,
            ),
        )
    }
}
