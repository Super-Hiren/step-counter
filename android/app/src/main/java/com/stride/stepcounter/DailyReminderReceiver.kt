package com.stride.stepcounter

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class DailyReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null) return
        val storage = StepStorage(context)
        StepNotificationManager.sendDailyCheckInIfNeeded(context, storage)
        // Ensure at least a 60s buffer so an early Doze wakeup schedules tomorrow instead of re-firing immediately.
        ReminderScheduler.syncSchedule(context, minimumLeadMillis = 60_000L)
    }

    companion object {
        const val ACTION_DAILY_REMINDER = "com.stride.stepcounter.action.DAILY_REMINDER"
    }
}
