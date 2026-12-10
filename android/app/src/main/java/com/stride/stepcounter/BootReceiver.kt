package com.stride.stepcounter

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return
        val action = intent.action ?: return

        when (action) {
            Intent.ACTION_BOOT_COMPLETED -> {
                StepStorage(context).markRebootPending()
                val outcome = StepCounterService.start(context)
                ReminderScheduler.syncSchedule(context)
                Log.i(TAG, "BOOT_COMPLETED service start outcome: $outcome")
            }
            Intent.ACTION_MY_PACKAGE_REPLACED -> {
                val outcome = StepCounterService.start(context)
                ReminderScheduler.syncSchedule(context)
                Log.i(TAG, "MY_PACKAGE_REPLACED service start outcome: $outcome")
            }
            Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> {
                ReminderScheduler.syncSchedule(context)
                StepCounterService.refreshNotification(context)
            }
        }
    }

    companion object {
        private const val TAG = "BootReceiver"
    }
}
