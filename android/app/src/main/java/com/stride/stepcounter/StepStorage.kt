package com.stride.stepcounter

import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import android.provider.Settings
import org.json.JSONObject
import java.time.LocalDate
import java.util.concurrent.CopyOnWriteArraySet

data class NativeSettings(
    val goal: Int = 10000,
    val remindersEnabled: Boolean = false,
    val reminderTime: String = "20:00",
)

data class DayRecord(
    val steps: Int,
    val activeMs: Long,
)

data class SensorBaseline(
    val baselineHardwareSteps: Long = -1L,
    val savedBootCount: Int = -1,
    val pendingRebootReset: Boolean = false,
    val lastStepElapsedMs: Long = -1L,
)

data class SensorProcessResult(
    val deltaSteps: Int,
    val addedActiveMs: Long,
    val dateKey: String,
    val todayRecord: DayRecord,
    val baseline: SensorBaseline,
)

/**
 * Pure step-delta and persistence state helper so first-reading, reboot,
 * midnight rollover, and Reset Today logic can be unit-tested on the JVM.
 */
object StepAccumulator {
    const val ACTIVE_MS_PER_BATCHED_STEP = 550L
    const val MAX_SINGLE_STEP_GAP_MS = 2500L
    private val DATE_KEY_REGEX = Regex("""^\d{4}-\d{2}-\d{2}$""")

    fun isValidDateKey(key: String): Boolean {
        if (!DATE_KEY_REGEX.matches(key)) return false
        return runCatching { LocalDate.parse(key).toString() == key }.getOrDefault(false)
    }

    fun processReading(
        days: MutableMap<String, DayRecord>,
        baseline: SensorBaseline,
        currentHardwareSteps: Long,
        currentBootCount: Int,
        nowElapsedMs: Long,
        dateKey: String,
    ): SensorProcessResult {
        val safeHardware = currentHardwareSteps.coerceAtLeast(0L)
        val bootCountChanged = baseline.savedBootCount >= 0 &&
            currentBootCount >= 0 &&
            currentBootCount != baseline.savedBootCount

        val rebootDetected = baseline.pendingRebootReset ||
            bootCountChanged ||
            (baseline.baselineHardwareSteps >= 0L && safeHardware < baseline.baselineHardwareSteps)

        val deltaLong: Long
        val nextLastElapsed: Long

        if (rebootDetected) {
            deltaLong = safeHardware
            nextLastElapsed = if (deltaLong > 0L) nowElapsedMs else -1L
        } else if (baseline.baselineHardwareSteps < 0L) {
            // First reading after install or cleared baseline: anchor to hardware counter.
            deltaLong = 0L
            nextLastElapsed = -1L
        } else {
            deltaLong = (safeHardware - baseline.baselineHardwareSteps).coerceAtLeast(0L)
            nextLastElapsed = if (deltaLong > 0L) nowElapsedMs else baseline.lastStepElapsedMs
        }

        val deltaSteps = deltaLong.coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
        val addedActiveMs = when {
            deltaSteps <= 0 -> 0L
            deltaSteps == 1 -> {
                val gap = nowElapsedMs - baseline.lastStepElapsedMs
                if (baseline.lastStepElapsedMs > 0L && gap in 1L..MAX_SINGLE_STEP_GAP_MS) gap else 0L
            }
            else -> deltaSteps.toLong() * ACTIVE_MS_PER_BATCHED_STEP
        }

        val existing = days[dateKey] ?: DayRecord(steps = 0, activeMs = 0L)
        val updatedToday = if (deltaSteps > 0) {
            val nextSteps = (existing.steps.toLong() + deltaSteps).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
            val nextActive = existing.activeMs + addedActiveMs
            DayRecord(steps = nextSteps, activeMs = nextActive).also { days[dateKey] = it }
        } else {
            existing
        }

        val nextBaseline = SensorBaseline(
            baselineHardwareSteps = safeHardware,
            savedBootCount = if (currentBootCount >= 0) currentBootCount else baseline.savedBootCount,
            pendingRebootReset = false,
            lastStepElapsedMs = nextLastElapsed,
        )

        return SensorProcessResult(
            deltaSteps = deltaSteps,
            addedActiveMs = addedActiveMs,
            dateKey = dateKey,
            todayRecord = updatedToday,
            baseline = nextBaseline,
        )
    }

    fun encodeDaysJson(days: Map<String, DayRecord>): String {
        val root = JSONObject()
        days.toSortedMap().forEach { (key, record) ->
            if (isValidDateKey(key)) {
                val entry = JSONObject()
                    .put("steps", record.steps.coerceAtLeast(0))
                    .put("activeMs", record.activeMs.coerceAtLeast(0L))
                root.put(key, entry)
            }
        }
        return root.toString()
    }

    fun decodeDaysJson(raw: String?): MutableMap<String, DayRecord> {
        val result = mutableMapOf<String, DayRecord>()
        if (raw.isNullOrBlank()) return result
        val root = runCatching { JSONObject(raw) }.getOrNull() ?: return result
        val keys = root.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            if (!isValidDateKey(key)) continue
            val obj = root.optJSONObject(key) ?: continue
            val steps = obj.optInt("steps", 0).coerceAtLeast(0)
            val activeMs = obj.optLong("activeMs", 0L).coerceAtLeast(0L)
            result[key] = DayRecord(steps = steps, activeMs = activeMs)
        }
        return result
    }

    fun decodeSettingsJson(raw: String?): NativeSettings {
        if (raw.isNullOrBlank()) return NativeSettings()
        val obj = runCatching { JSONObject(raw) }.getOrNull() ?: return NativeSettings()
        val goal = obj.optInt("goal", 10000).coerceIn(1000, 100000)
        val remindersEnabled = obj.optBoolean("remindersEnabled", false)
        val rawTime = obj.optString("reminderTime", "20:00")
        val validTime = Regex("""^(?:[01]\d|2[0-3]):[0-5]\d$""").matches(rawTime)
        return NativeSettings(
            goal = goal,
            remindersEnabled = remindersEnabled,
            reminderTime = if (validTime) rawTime else "20:00",
        )
    }
}

class StepStorage(context: Context) {
    private val appContext = context.applicationContext
    private val prefs: SharedPreferences =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getTodayKey(): String = LocalDate.now().toString()

    fun getDays(): Map<String, DayRecord> = synchronized(LOCK) {
        readDaysLocked().toMap()
    }

    fun getTodayRecord(): DayRecord = synchronized(LOCK) {
        val today = getTodayKey()
        readDaysLocked()[today] ?: DayRecord(0, 0L)
    }

    fun recordHardwareSteps(rawStepValue: Float): SensorProcessResult = synchronized(LOCK) {
        val hardwareSteps = if (rawStepValue.isFinite()) rawStepValue.toLong().coerceAtLeast(0L) else 0L
        val days = readDaysLocked()
        val baseline = readBaselineLocked()
        val today = getTodayKey()
        val bootCount = readSystemBootCount()
        val nowElapsed = SystemClock.elapsedRealtime()

        val result = StepAccumulator.processReading(
            days = days,
            baseline = baseline,
            currentHardwareSteps = hardwareSteps,
            currentBootCount = bootCount,
            nowElapsedMs = nowElapsed,
            dateKey = today,
        )

        writeStateLocked(days = if (result.deltaSteps > 0) days else null, baseline = result.baseline)
        if (result.deltaSteps > 0) {
            notifyListeners(days.toMap(), today)
        }
        result
    }

    fun markRebootPending() = synchronized(LOCK) {
        val current = readBaselineLocked()
        val updated = current.copy(
            baselineHardwareSteps = -1L,
            pendingRebootReset = true,
            lastStepElapsedMs = -1L,
        )
        writeStateLocked(days = null, baseline = updated)
    }

    fun resetToday(): Map<String, DayRecord> = synchronized(LOCK) {
        val today = getTodayKey()
        val days = readDaysLocked()
        days[today] = DayRecord(steps = 0, activeMs = 0L)
        val baseline = readBaselineLocked().copy(lastStepElapsedMs = -1L)
        writeStateLocked(days = days, baseline = baseline)
        if (prefs.getString(KEY_GOAL_SENT_DATE, null) == today) {
            prefs.edit().remove(KEY_GOAL_SENT_DATE).commit()
        }
        val snapshot = days.toMap()
        notifyListeners(snapshot, today)
        snapshot
    }

    fun replaceDays(nextDays: Map<String, DayRecord>): Map<String, DayRecord> = synchronized(LOCK) {
        val today = getTodayKey()
        val sanitized = nextDays
            .filterKeys { StepAccumulator.isValidDateKey(it) }
            .mapValues { (_, v) -> DayRecord(v.steps.coerceAtLeast(0), v.activeMs.coerceAtLeast(0L)) }
            .toMutableMap()
        val baseline = readBaselineLocked().copy(lastStepElapsedMs = -1L)
        writeStateLocked(days = sanitized, baseline = baseline)
        val snapshot = sanitized.toMap()
        notifyListeners(snapshot, today)
        snapshot
    }

    fun clearAll(): Map<String, DayRecord> = synchronized(LOCK) {
        val today = getTodayKey()
        val empty = mutableMapOf<String, DayRecord>()
        val baseline = readBaselineLocked().copy(lastStepElapsedMs = -1L)
        writeStateLocked(
            days = empty,
            baseline = baseline,
            clearSettings = true,
            clearNotificationState = true,
        )
        val snapshot = empty.toMap()
        notifyListeners(snapshot, today)
        snapshot
    }

    fun getSettingsJson(): String? = synchronized(LOCK) {
        prefs.getString(KEY_SETTINGS_JSON, null)
    }

    fun getNativeSettings(): NativeSettings = synchronized(LOCK) {
        StepAccumulator.decodeSettingsJson(prefs.getString(KEY_SETTINGS_JSON, null))
    }

    fun saveSettingsJson(rawJson: String) = synchronized(LOCK) {
        prefs.edit().putString(KEY_SETTINGS_JSON, rawJson).commit()
    }

    fun tryMarkGoalNotificationSent(dateKey: String): Boolean = synchronized(LOCK) {
        if (prefs.getString(KEY_GOAL_SENT_DATE, null) == dateKey) return@synchronized false
        prefs.edit().putString(KEY_GOAL_SENT_DATE, dateKey).commit()
        true
    }

    fun markGoalNotificationSentIfAlreadyMet(dateKey: String, goal: Int) = synchronized(LOCK) {
        val todaySteps = readDaysLocked()[dateKey]?.steps ?: 0
        if (todaySteps >= goal) {
            prefs.edit().putString(KEY_GOAL_SENT_DATE, dateKey).commit()
        }
    }

    fun getReminderNotificationSentDate(): String? = synchronized(LOCK) {
        prefs.getString(KEY_REMINDER_SENT_DATE, null)
    }

    fun tryMarkReminderNotificationSent(dateKey: String): Boolean = synchronized(LOCK) {
        if (prefs.getString(KEY_REMINDER_SENT_DATE, null) == dateKey) return@synchronized false
        prefs.edit().putString(KEY_REMINDER_SENT_DATE, dateKey).commit()
        true
    }

    private fun readDaysLocked(): MutableMap<String, DayRecord> =
        StepAccumulator.decodeDaysJson(prefs.getString(KEY_DAYS_JSON, null))

    private fun readBaselineLocked(): SensorBaseline = SensorBaseline(
        baselineHardwareSteps = prefs.getLong(KEY_BASELINE_STEPS, -1L),
        savedBootCount = prefs.getInt(KEY_BOOT_COUNT, -1),
        pendingRebootReset = prefs.getBoolean(KEY_PENDING_REBOOT, false),
        lastStepElapsedMs = prefs.getLong(KEY_LAST_STEP_ELAPSED, -1L),
    )

    private fun writeStateLocked(
        days: Map<String, DayRecord>?,
        baseline: SensorBaseline,
        clearSettings: Boolean = false,
        clearNotificationState: Boolean = false,
    ) {
        val editor = prefs.edit()
        if (days != null) {
            editor.putString(KEY_DAYS_JSON, StepAccumulator.encodeDaysJson(days))
        }
        if (clearSettings) {
            editor.remove(KEY_SETTINGS_JSON)
        }
        if (clearNotificationState) {
            editor.remove(KEY_GOAL_SENT_DATE)
            editor.remove(KEY_REMINDER_SENT_DATE)
        }
        editor.putLong(KEY_BASELINE_STEPS, baseline.baselineHardwareSteps)
        editor.putInt(KEY_BOOT_COUNT, baseline.savedBootCount)
        editor.putBoolean(KEY_PENDING_REBOOT, baseline.pendingRebootReset)
        editor.putLong(KEY_LAST_STEP_ELAPSED, baseline.lastStepElapsedMs)
        editor.commit()
    }

    private fun readSystemBootCount(): Int = runCatching {
        Settings.Global.getInt(appContext.contentResolver, Settings.Global.BOOT_COUNT)
    }.getOrDefault(-1)

    companion object {
        private const val PREFS_NAME = "stride_native_step_store"
        private const val KEY_DAYS_JSON = "days_json"
        private const val KEY_SETTINGS_JSON = "settings_json"
        private const val KEY_GOAL_SENT_DATE = "goal_notification_sent_date"
        private const val KEY_REMINDER_SENT_DATE = "reminder_notification_sent_date"
        private const val KEY_BASELINE_STEPS = "baseline_hardware_steps"
        private const val KEY_BOOT_COUNT = "saved_boot_count"
        private const val KEY_PENDING_REBOOT = "pending_reboot_reset"
        private const val KEY_LAST_STEP_ELAPSED = "last_step_elapsed_ms"

        private val LOCK = Any()
        private val listeners = CopyOnWriteArraySet<(Map<String, DayRecord>, String) -> Unit>()

        fun addListener(listener: (Map<String, DayRecord>, String) -> Unit) {
            listeners.add(listener)
        }

        fun removeListener(listener: (Map<String, DayRecord>, String) -> Unit) {
            listeners.remove(listener)
        }

        private fun notifyListeners(days: Map<String, DayRecord>, today: String) {
            listeners.forEach { listener ->
                runCatching { listener(days, today) }
            }
        }
    }
}
