package com.jalmeter.app.model

import java.text.NumberFormat
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

enum class SyncStatus {
    SYNCED,
    SYNCING,
    OFFLINE_QUEUED,
    OFFLINE
}

data class Workspace(
    val id: String = "",
    val name: String = "Main Pump Station",
    val ownerUid: String = "",
    val memberUids: List<String> = emptyList(),
    val hourlyRate: Double = 100.0,
    val inviteCode: String = ""
)

data class MotorState(
    val status: String = "idle", // "idle" | "running" | "paused"
    val sessionId: String? = null,
    val farmerId: String? = null,
    val farmerName: String? = null,
    val farmId: String? = null,
    val farmName: String? = null,
    val startedAtMs: Long? = null,
    val pausedAtMs: Long? = null,
    val accumulatedPausedMs: Long = 0L,
    val hourlyRateAtStart: Double = 0.0,
    val startedByUid: String? = null,
    val startedByDeviceId: String? = null,
    val startedByDeviceName: String? = null,
    val ownerUid: String = "",
    val memberUids: List<String> = emptyList()
)

data class Farmer(
    val id: String = "",
    val name: String = "",
    val mobile: String = "",
    val ownerUid: String = "",
    val memberUids: List<String> = emptyList()
)

data class Farm(
    val id: String = "",
    val farmerId: String = "",
    val name: String = "",
    val ownerUid: String = "",
    val memberUids: List<String> = emptyList()
)

data class MotorSession(
    val id: String = "",
    val farmerId: String = "",
    val farmerName: String = "",
    val farmId: String = "",
    val farmName: String = "",
    val date: String = "",
    val startTimeMs: Long = 0L,
    val stopTimeMs: Long = 0L,
    val pausedMinutes: Int = 0,
    val pausedMs: Long = 0L,
    val billableMinutes: Int = 0,
    val hourlyRateSnapshot: Double = 100.0,
    val chargeAmount: Double = 0.0,
    val source: String = "live",
    val notes: String = "",
    val loggedByUid: String = "",
    val loggedByDeviceName: String = "",
    val ownerUid: String = "",
    val memberUids: List<String> = emptyList()
)

object BillingFormatter {
    fun formatDuration(totalMinutes: Int): String {
        val mins = max(0, totalMinutes)
        if (mins < 60) return "$mins min"
        val hrs = mins / 60
        val rem = mins % 60
        return if (rem == 0) "$hrs hr" else "$hrs hr $rem min"
    }

    fun calculateCharge(billableMinutes: Double, hourlyRate: Double): Double {
        val raw = (max(0.0, billableMinutes) / 60.0) * max(0.0, hourlyRate)
        return (raw * 100.0).roundToInt() / 100.0
    }

    fun formatRupees(amount: Double): String {
        val rounded = (amount * 100.0).roundToInt() / 100.0
        val fmt = NumberFormat.getCurrencyInstance(Locale("en", "IN"))
        val isWhole = kotlin.math.abs(rounded - rounded.roundToInt()) < 0.005
        fmt.minimumFractionDigits = if (isWhole) 0 else 2
        fmt.maximumFractionDigits = 2
        return fmt.format(rounded)
    }

    fun formatStopwatch(ms: Long): String {
        val totalSec = max(0L, ms / 1000L)
        val hrs = totalSec / 3600L
        val mins = (totalSec % 3600L) / 60L
        val secs = totalSec % 60L
        return if (hrs > 0) {
            String.format(Locale.US, "%02d:%02d:%02d", hrs, mins, secs)
        } else {
            String.format(Locale.US, "%02d:%02d", mins, secs)
        }
    }
}
