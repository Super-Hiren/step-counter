package com.stride.stepcounter

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.time.ZonedDateTime

object ReminderLogic {
    private val TIME_REGEX = Regex("""^([01]\d|2[0-3]):([0-5]\d)$""")

    fun parseReminderTime(time: String?): Pair<Int, Int> {
        val match = time?.let { TIME_REGEX.matchEntire(it) } ?: return 20 to 0
        return match.groupValues[1].toInt() to match.groupValues[2].toInt()
    }

    fun computeNextTriggerMillis(
        hour: Int,
        minute: Int,
        now: ZonedDateTime,
        minimumLeadMillis: Long = 0L,
    ): Long {
        val nowMillis = now.toInstant().toEpochMilli()
        val todayTarget = now.withHour(hour).withMinute(minute).withSecond(0).withNano(0)
        val target = if (todayTarget.toInstant().toEpochMilli() > nowMillis + minimumLeadMillis) {
            todayTarget
        } else {
            todayTarget.plusDays(1)
        }
        return target.toInstant().toEpochMilli()
    }

    fun shouldSendGoalNotification(
        settings: NativeSettings,
        previousSteps: Int,
        newSteps: Int,
        goalSentDate: String?,
        dateKey: String,
        hasPermission: Boolean,
    ): Boolean {
        if (!settings.remindersEnabled || !hasPermission) return false
        if (goalSentDate == dateKey) return false
        return previousSteps < settings.goal && newSteps >= settings.goal
    }

    fun shouldSendDailyCheckIn(
        settings: NativeSettings,
        todaySteps: Int,
        reminderSentDate: String?,
        todayKey: String,
        hasPermission: Boolean,
    ): Boolean {
        if (!settings.remindersEnabled || !hasPermission) return false
        if (reminderSentDate == todayKey) return false
        return todaySteps < settings.goal
    }
}

object ReminderScheduler {
    private const val REQUEST_CODE = 4201

    fun syncSchedule(context: Context, minimumLeadMillis: Long = 0L) {
        val storage = StepStorage(context)
        val settings = storage.getNativeSettings()
        if (!settings.remindersEnabled || !StepCounterService.hasNotificationPermission(context)) {
            cancel(context)
            return
        }

        val (hour, minute) = ReminderLogic.parseReminderTime(settings.reminderTime)
        val triggerAtMillis = ReminderLogic.computeNextTriggerMillis(
            hour = hour,
            minute = minute,
            now = ZonedDateTime.now(),
            minimumLeadMillis = minimumLeadMillis,
        )
        scheduleAt(context, triggerAtMillis)
    }

    fun cancel(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pendingIntent = buildPendingIntent(context, PendingIntent.FLAG_NO_CREATE) ?: return
        alarmManager.cancel(pendingIntent)
        pendingIntent.cancel()
    }

    private fun scheduleAt(context: Context, triggerAtMillis: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pendingIntent = buildPendingIntent(context, PendingIntent.FLAG_UPDATE_CURRENT) ?: return

        val canScheduleExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()
        if (canScheduleExact) {
            runCatching {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
                return
            }
        }
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
    }

    private fun buildPendingIntent(context: Context, flags: Int): PendingIntent? {
        val intent = Intent(context, DailyReminderReceiver::class.java).apply {
            action = DailyReminderReceiver.ACTION_DAILY_REMINDER
        }
        return PendingIntent.getBroadcast(
            context,
            REQUEST_CODE,
            intent,
            flags or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
