package com.stride.stepcounter

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.text.NumberFormat
import java.util.Locale

class StepCounterService : Service(), SensorEventListener {

    enum class StartOutcome {
        STARTED,
        NO_SENSOR,
        PERMISSION_DENIED,
        RESTRICTED,
    }

    private lateinit var storage: StepStorage
    private var sensorManager: SensorManager? = null
    private var stepSensor: Sensor? = null
    private var sensorRegistered = false
    private var lastNotificationDate: String = ""
    private var lastNotificationSteps: Int = -1

    private val dateChangeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            refreshNotification(force = true)
        }
    }
    private var dateReceiverRegistered = false

    override fun onCreate() {
        super.onCreate()
        storage = StepStorage(this)
        sensorManager = getSystemService(SENSOR_SERVICE) as? SensorManager
        stepSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        createNotificationChannel()
        registerDateReceiver()
        activeInstance = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!hasActivityRecognitionPermission(this) || stepSensor == null) {
            isRunning = false
            stopSelf()
            return START_NOT_STICKY
        }

        if (!promoteToForeground()) {
            isRunning = false
            stopSelf()
            return START_NOT_STICKY
        }

        isRunning = true

        when (intent?.action) {
            ACTION_STOP -> {
                isRunning = false
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_FLUSH -> {
                ensureSensorRegistered()
                sensorManager?.flush(this)
                refreshNotification(force = true)
            }
            ACTION_REFRESH_NOTIFICATION -> {
                ensureSensorRegistered()
                refreshNotification(force = true)
            }
            else -> {
                ensureSensorRegistered()
                refreshNotification(force = false)
            }
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onSensorChanged(event: SensorEvent?) {
        if (event == null || event.sensor.type != Sensor.TYPE_STEP_COUNTER) return
        val rawValue = event.values.firstOrNull() ?: return
        if (!rawValue.isFinite()) return

        val result = storage.recordHardwareSteps(rawValue)
        if (result.deltaSteps > 0) {
            val previousSteps = (result.todayRecord.steps - result.deltaSteps).coerceAtLeast(0)
            StepNotificationManager.maybeNotifyGoalCompleted(
                context = this,
                storage = storage,
                dateKey = result.dateKey,
                previousSteps = previousSteps,
                newSteps = result.todayRecord.steps,
            )
        }
        if (result.deltaSteps > 0 || result.dateKey != lastNotificationDate) {
            updateNotification(result.dateKey, result.todayRecord.steps, force = false)
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        // Not needed for TYPE_STEP_COUNTER.
    }

    override fun onDestroy() {
        isRunning = false
        if (activeInstance === this) {
            activeInstance = null
        }
        if (sensorRegistered) {
            sensorManager?.unregisterListener(this)
            sensorRegistered = false
        }
        if (dateReceiverRegistered) {
            runCatching { unregisterReceiver(dateChangeReceiver) }
            dateReceiverRegistered = false
        }
        super.onDestroy()
    }

    private fun ensureSensorRegistered() {
        if (sensorRegistered) return
        val sensor = stepSensor ?: return
        val manager = sensorManager ?: return
        // Hardware-batched TYPE_STEP_COUNTER lets the SoC sleep between batches without WakeLocks.
        sensorRegistered = manager.registerListener(
            this,
            sensor,
            SensorManager.SENSOR_DELAY_NORMAL,
            SENSOR_BATCH_LATENCY_US,
        )
        if (!sensorRegistered) {
            Log.w(TAG, "Failed to register TYPE_STEP_COUNTER listener")
        }
    }

    private fun promoteToForeground(): Boolean {
        val today = storage.getTodayKey()
        val steps = storage.getTodayRecord().steps
        val notification = buildNotification(steps)
        return try {
            val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
            } else {
                0
            }
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
            lastNotificationDate = today
            lastNotificationSteps = steps
            true
        } catch (ex: Exception) {
            Log.w(TAG, "Unable to enter foreground for step tracking", ex)
            false
        }
    }

    private fun refreshNotification(force: Boolean) {
        val today = storage.getTodayKey()
        val steps = storage.getTodayRecord().steps
        updateNotification(today, steps, force)
    }

    private fun updateNotification(dateKey: String, steps: Int, force: Boolean) {
        if (!force && dateKey == lastNotificationDate && steps == lastNotificationSteps) return
        lastNotificationDate = dateKey
        lastNotificationSteps = steps
        val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return
        runCatching {
            manager.notify(NOTIFICATION_ID, buildNotification(steps))
        }
    }

    private fun buildNotification(steps: Int): Notification {
        val formattedSteps = NumberFormat.getIntegerInstance(Locale.getDefault()).format(steps)
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val iconRes = applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_menu_directions

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(iconRes)
            .setContentTitle("Stride")
            .setContentText("Today: $formattedSteps steps")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(contentIntent)
            .build()
    }

    private fun createNotificationChannel() {
        val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Step tracking",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Keeps automatic step counting active in the background."
            setShowBadge(false)
            enableLights(false)
            enableVibration(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun registerDateReceiver() {
        if (dateReceiverRegistered) return
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_DATE_CHANGED)
            addAction(Intent.ACTION_TIME_CHANGED)
            addAction(Intent.ACTION_TIMEZONE_CHANGED)
        }
        ContextCompat.registerReceiver(
            this,
            dateChangeReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        dateReceiverRegistered = true
    }

    companion object {
        private const val TAG = "StepCounterService"
        private const val CHANNEL_ID = "stride_step_tracking"
        private const val NOTIFICATION_ID = 4101
        private const val SENSOR_BATCH_LATENCY_US = 5_000_000

        const val ACTION_START = "com.stride.stepcounter.action.START"
        const val ACTION_STOP = "com.stride.stepcounter.action.STOP"
        const val ACTION_FLUSH = "com.stride.stepcounter.action.FLUSH"
        const val ACTION_REFRESH_NOTIFICATION = "com.stride.stepcounter.action.REFRESH_NOTIFICATION"

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        private var activeInstance: StepCounterService? = null

        fun hasStepCounterSensor(context: Context): Boolean {
            val manager = context.getSystemService(SENSOR_SERVICE) as? SensorManager ?: return false
            return manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
        }

        fun hasActivityRecognitionPermission(context: Context): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.ACTIVITY_RECOGNITION,
            ) == PackageManager.PERMISSION_GRANTED
        }

        fun hasNotificationPermission(context: Context): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        }

        fun start(context: Context, action: String = ACTION_START): StartOutcome {
            if (!hasStepCounterSensor(context)) return StartOutcome.NO_SENSOR
            if (!hasActivityRecognitionPermission(context)) return StartOutcome.PERMISSION_DENIED

            val intent = Intent(context, StepCounterService::class.java).apply {
                this.action = action
            }
            return try {
                ContextCompat.startForegroundService(context, intent)
                StartOutcome.STARTED
            } catch (ex: Exception) {
                Log.w(TAG, "Foreground service start restricted", ex)
                StartOutcome.RESTRICTED
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, StepCounterService::class.java)
            runCatching { context.stopService(intent) }
        }

        fun flush(context: Context): Boolean {
            val instance = activeInstance ?: return false
            val manager = instance.sensorManager ?: return false
            return manager.flush(instance)
        }

        fun refreshNotification(context: Context) {
            if (!isRunning) return
            activeInstance?.refreshNotification(force = true)
        }
    }
}
