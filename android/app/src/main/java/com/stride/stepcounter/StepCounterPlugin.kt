package com.stride.stepcounter

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONObject
import java.io.File

@CapacitorPlugin(
    name = "StepCounter",
    permissions = [
        Permission(
            alias = "activityRecognition",
            strings = [Manifest.permission.ACTIVITY_RECOGNITION],
        ),
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS],
        ),
    ],
)
class StepCounterPlugin : Plugin() {

    private lateinit var storage: StepStorage
    private val mainHandler = Handler(Looper.getMainLooper())

    private val storageListener: (Map<String, DayRecord>, String) -> Unit = { days, today ->
        mainHandler.post {
            val payload = buildDaysPayload(days, today).apply {
                put("running", StepCounterService.isRunning)
                put("hasSensor", StepCounterService.hasStepCounterSensor(context))
            }
            notifyListeners("stepsUpdated", payload)
        }
    }

    override fun load() {
        storage = StepStorage(context)
        StepStorage.addListener(storageListener)
    }

    override fun handleOnResume() {
        super.handleOnResume()
        if (StepCounterService.hasStepCounterSensor(context) &&
            StepCounterService.hasActivityRecognitionPermission(context)
        ) {
            StepCounterService.start(context, StepCounterService.ACTION_FLUSH)
        }
        ReminderScheduler.syncSchedule(context)
    }

    override fun handleOnDestroy() {
        StepStorage.removeListener(storageListener)
        super.handleOnDestroy()
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        call.resolve(buildStatusObject())
    }

    @PluginMethod
    @PermissionCallback
    override fun checkPermissions(call: PluginCall) {
        call.resolve(buildPermissionStatesObject())
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val requestedAliases = mutableListOf<String>()
        val requestedArray = call.getArray("permissions")
        if (requestedArray == null || requestedArray.length() == 0) {
            requestedAliases.add("activityRecognition")
            requestedAliases.add("notifications")
        } else {
            for (i in 0 until requestedArray.length()) {
                val alias = requestedArray.optString(i)
                if (alias == "activityRecognition" || alias == "notifications") {
                    requestedAliases.add(alias)
                }
            }
            if (requestedAliases.isEmpty()) {
                call.reject("No valid permission alias was requested.")
                return
            }
        }

        val runtimeAliases = mutableListOf<String>()
        if ("activityRecognition" in requestedAliases && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runtimeAliases.add("activityRecognition")
        }
        if ("notifications" in requestedAliases && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runtimeAliases.add("notifications")
        }

        if (runtimeAliases.isEmpty()) {
            call.resolve(buildPermissionStatesObject())
            return
        }

        requestPermissionForAliases(runtimeAliases.toTypedArray(), call, "checkPermissions")
    }

    @PluginMethod
    fun startTracking(call: PluginCall) {
        if (!StepCounterService.hasStepCounterSensor(context)) {
            call.resolve(
                buildStatusObject().apply {
                    put("started", false)
                    put("reason", "no_sensor")
                },
            )
            return
        }

        if (!StepCounterService.hasActivityRecognitionPermission(context)) {
            val shouldRequest = call.getBoolean("requestPermission", true) ?: true
            if (shouldRequest && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                requestPermissionForAlias("activityRecognition", call, "startTrackingPermissionCallback")
                return
            }
            call.resolve(
                buildStatusObject().apply {
                    put("started", false)
                    put("reason", "permission_denied")
                },
            )
            return
        }

        val outcome = StepCounterService.start(context)
        call.resolve(
            buildStatusObject().apply {
                put("started", outcome == StepCounterService.StartOutcome.STARTED)
                put("reason", outcome.name.lowercase())
            },
        )
    }

    @PermissionCallback
    private fun startTrackingPermissionCallback(call: PluginCall) {
        if (!StepCounterService.hasActivityRecognitionPermission(context)) {
            call.resolve(
                buildStatusObject().apply {
                    put("started", false)
                    put("reason", "permission_denied")
                },
            )
            return
        }

        val outcome = StepCounterService.start(context)
        call.resolve(
            buildStatusObject().apply {
                put("started", outcome == StepCounterService.StartOutcome.STARTED)
                put("reason", outcome.name.lowercase())
            },
        )
    }

    @PluginMethod
    fun stopTracking(call: PluginCall) {
        StepCounterService.stop(context)
        call.resolve(buildStatusObject().apply { put("running", false) })
    }

    @PluginMethod
    fun flush(call: PluginCall) {
        val flushed = StepCounterService.flush(context)
        val today = storage.getTodayKey()
        val days = storage.getDays()
        call.resolve(
            buildDaysPayload(days, today).apply {
                put("flushed", flushed)
            },
        )
    }

    @PluginMethod
    fun getDays(call: PluginCall) {
        val today = storage.getTodayKey()
        val days = storage.getDays()
        call.resolve(buildDaysPayload(days, today))
    }

    @PluginMethod
    fun setDays(call: PluginCall) {
        val rawDays = call.getObject("days")
        if (rawDays == null) {
            call.reject("Missing 'days' object.")
            return
        }

        val parsed = parseDaysObject(rawDays)
        if (parsed == null) {
            call.reject("Invalid 'days' format. Expected YYYY-MM-DD entries with non-negative integer steps and activeMs.")
            return
        }

        val updated = storage.replaceDays(parsed)
        val today = storage.getTodayKey()
        storage.markGoalNotificationSentIfAlreadyMet(today, storage.getNativeSettings().goal)
        StepCounterService.refreshNotification(context)
        call.resolve(buildDaysPayload(updated, today))
    }

    @PluginMethod
    fun resetToday(call: PluginCall) {
        val updated = storage.resetToday()
        StepCounterService.refreshNotification(context)
        call.resolve(buildDaysPayload(updated, storage.getTodayKey()))
    }

    @PluginMethod
    fun clearAll(call: PluginCall) {
        val updated = storage.clearAll()
        ReminderScheduler.cancel(context)
        StepCounterService.refreshNotification(context)
        call.resolve(buildDaysPayload(updated, storage.getTodayKey()))
    }

    @PluginMethod
    fun getSettings(call: PluginCall) {
        val raw = storage.getSettingsJson()
        val settingsObj = if (raw.isNullOrBlank()) null else runCatching { JSObject(raw) }.getOrNull()
        call.resolve(
            JSObject().apply {
                put("settings", settingsObj ?: JSONObject.NULL)
            },
        )
    }

    @PluginMethod
    fun setSettings(call: PluginCall) {
        val rawSettings = call.getObject("settings")
        if (rawSettings == null) {
            call.reject("Missing 'settings' object.")
            return
        }
        storage.saveSettingsJson(rawSettings.toString())
        ReminderScheduler.syncSchedule(context)
        call.resolve(
            JSObject().apply {
                put("settings", rawSettings)
            },
        )
    }

    @PluginMethod
    fun shareBackup(call: PluginCall) {
        val content = call.getString("content")
        if (content == null) {
            call.reject("Missing backup content.")
            return
        }
        val rawName = call.getString("filename") ?: "stride-backup.json"
        val safeName = rawName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "stride-backup.json" }
        try {
            val file = File(context.cacheDir, safeName)
            file.writeText(content, Charsets.UTF_8)
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "application/json"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, safeName)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(shareIntent, "Export Stride backup").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity?.startActivity(chooser) ?: context.startActivity(chooser)
            call.resolve(JSObject().apply { put("shared", true) })
        } catch (ex: Exception) {
            call.reject("Could not export backup file.", ex)
        }
    }

    private fun buildPermissionStatesObject(): JSObject {
        val states = getPermissionStates()
        val activityState = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            PermissionState.GRANTED.toString()
        } else {
            (states["activityRecognition"] ?: PermissionState.PROMPT).toString()
        }

        val notificationState = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            PermissionState.GRANTED.toString()
        } else {
            (states["notifications"] ?: PermissionState.PROMPT).toString()
        }

        return JSObject().apply {
            put("activityRecognition", activityState)
            put("notifications", notificationState)
        }
    }

    private fun buildStatusObject(): JSObject {
        val today = storage.getTodayKey()
        val todayRecord = storage.getTodayRecord()
        val perms = buildPermissionStatesObject()
        return JSObject().apply {
            put("hasSensor", StepCounterService.hasStepCounterSensor(context))
            put("running", StepCounterService.isRunning)
            put("activityRecognition", perms.getString("activityRecognition"))
            put("notifications", perms.getString("notifications"))
            put("today", today)
            put("todaySteps", todayRecord.steps)
            put("todayActiveMs", todayRecord.activeMs)
            put("sdkInt", Build.VERSION.SDK_INT)
        }
    }

    private fun buildDaysPayload(days: Map<String, DayRecord>, today: String): JSObject {
        val daysJson = JSObject()
        days.toSortedMap().forEach { (key, record) ->
            val entry = JSObject().apply {
                put("steps", record.steps)
                put("activeMs", record.activeMs)
            }
            daysJson.put(key, entry)
        }
        val todayRecord = days[today] ?: DayRecord(0, 0L)
        return JSObject().apply {
            put("days", daysJson)
            put("today", today)
            put("todaySteps", todayRecord.steps)
            put("todayActiveMs", todayRecord.activeMs)
        }
    }

    private fun parseDaysObject(rawDays: JSONObject): Map<String, DayRecord>? {
        val result = mutableMapOf<String, DayRecord>()
        val keys = rawDays.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            if (!StepAccumulator.isValidDateKey(key)) return null
            val entry = rawDays.optJSONObject(key) ?: return null
            if (!entry.has("steps") || !entry.has("activeMs")) return null
            val stepsNum = entry.opt("steps") as? Number ?: return null
            val activeNum = entry.opt("activeMs") as? Number ?: return null
            val stepsDouble = stepsNum.toDouble()
            val activeDouble = activeNum.toDouble()
            if (!stepsDouble.isFinite() || !activeDouble.isFinite()) return null
            if (stepsDouble < 0 || activeDouble < 0) return null
            if (stepsDouble != stepsNum.toLong().toDouble() || activeDouble != activeNum.toLong().toDouble()) return null

            result[key] = DayRecord(
                steps = stepsNum.toLong().coerceAtMost(Int.MAX_VALUE.toLong()).toInt(),
                activeMs = activeNum.toLong(),
            )
        }
        return result
    }
}
