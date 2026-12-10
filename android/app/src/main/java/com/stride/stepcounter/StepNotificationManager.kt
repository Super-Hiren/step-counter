package com.stride.stepcounter

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.floor
import kotlin.math.max

object StepNotificationManager {
    private const val REMINDERS_CHANNEL_ID = "stride_step_reminders"
    private const val GOAL_NOTIFICATION_ID = 4102
    private const val CHECKIN_NOTIFICATION_ID = 4103

    fun maybeNotifyGoalCompleted(
        context: Context,
        storage: StepStorage,
        dateKey: String,
        previousSteps: Int,
        newSteps: Int,
    ) {
        val settings = storage.getNativeSettings()
        val hasPermission = StepCounterService.hasNotificationPermission(context)
        if (!ReminderLogic.shouldSendGoalNotification(
                settings = settings,
                previousSteps = previousSteps,
                newSteps = newSteps,
                goalSentDate = null,
                dateKey = dateKey,
                hasPermission = hasPermission,
            )
        ) {
            return
        }
        if (!storage.tryMarkGoalNotificationSent(dateKey)) return

        val formattedGoal = NumberFormat.getIntegerInstance(Locale.getDefault()).format(settings.goal)
        postNotification(
            context = context,
            notificationId = GOAL_NOTIFICATION_ID,
            title = "Daily step goal reached!",
            body = "You reached your $formattedGoal-step goal. Great work!",
        )
    }

    fun sendDailyCheckInIfNeeded(context: Context, storage: StepStorage) {
        val settings = storage.getNativeSettings()
        val hasPermission = StepCounterService.hasNotificationPermission(context)
        val today = storage.getTodayKey()
        val todaySteps = storage.getTodayRecord().steps
        val reminderSentDate = storage.getReminderNotificationSentDate()

        if (settings.remindersEnabled && hasPermission && todaySteps >= settings.goal) {
            storage.tryMarkReminderNotificationSent(today)
            return
        }
        if (!ReminderLogic.shouldSendDailyCheckIn(
                settings = settings,
                todaySteps = todaySteps,
                reminderSentDate = reminderSentDate,
                todayKey = today,
                hasPermission = hasPermission,
            )
        ) {
            return
        }
        if (!storage.tryMarkReminderNotificationSent(today)) return

        val remaining = max(0, settings.goal - todaySteps)
        val progressPercent = if (settings.goal > 0) {
            floor((todaySteps.toDouble() / settings.goal.toDouble()) * 100.0).toInt()
        } else {
            0
        }
        val formattedRemaining = NumberFormat.getIntegerInstance(Locale.getDefault()).format(remaining)
        postNotification(
            context = context,
            notificationId = CHECKIN_NOTIFICATION_ID,
            title = "Your daily step check-in",
            body = "You are at $progressPercent% of your goal, with $formattedRemaining steps to go.",
        )
    }

    private fun postNotification(
        context: Context,
        notificationId: Int,
        title: String,
        body: String,
    ) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureChannel(manager)

        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentIntent = PendingIntent.getActivity(
            context,
            notificationId,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val iconRes = context.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_menu_directions

        val notification = NotificationCompat.Builder(context, REMINDERS_CHANNEL_ID)
            .setSmallIcon(iconRes)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent)
            .build()

        runCatching { manager.notify(notificationId, notification) }
    }

    private fun ensureChannel(manager: NotificationManager) {
        val channel = NotificationChannel(
            REMINDERS_CHANNEL_ID,
            "Daily reminders & goals",
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Notifications when you reach your daily step goal or for scheduled check-ins."
        }
        manager.createNotificationChannel(channel)
    }
}
