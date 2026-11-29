package com.jalmeter.app.data

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.PersistentCacheSettings
import com.jalmeter.app.model.BillingFormatter
import com.jalmeter.app.model.Farm
import com.jalmeter.app.model.Farmer
import com.jalmeter.app.model.MotorSession
import com.jalmeter.app.model.MotorState
import com.jalmeter.app.model.SyncStatus
import com.jalmeter.app.model.Workspace
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

class PumpRepository {
    val auth: FirebaseAuth = FirebaseAuth.getInstance()
    val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        FirebaseApp.getInstance(),
        "ai-studio-c9aea817-767f-4acd-88d3-9b30205cf69a"
    ).apply {
        firestoreSettings = FirebaseFirestoreSettings.Builder()
            .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
            .build()
    }

    private fun newId(prefix: String): String =
        "${prefix}_${UUID.randomUUID().toString().replace("-", "").take(16)}"

    private fun newInviteCode(): String {
        val chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        return (1..6).map { chars.random() }.joinToString("")
    }

    private fun toLocalDate(ms: Long): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(ms))

    suspend fun ensureWorkspace(user: FirebaseUser): String {
        val userRef = db.collection("users").document(user.uid)
        val userSnap = userRef.get().await()
        val existingWsId = userSnap.getString("activeWorkspaceId")
        if (!existingWsId.isNullOrBlank()) return existingWsId

        val ownedSnap = db.collection("workspaces")
            .whereEqualTo("ownerUid", user.uid)
            .limit(1)
            .get()
            .await()

        val displayName = (user.displayName ?: user.email?.substringBefore("@") ?: "Operator").take(100)
        val email = (user.email ?: "").take(150)

        if (!ownedSnap.isEmpty) {
            val doc = ownedSnap.documents.first()
            val wsId = doc.id
            val wsName = doc.getString("name") ?: "Main Pump Station"
            db.runBatch { batch ->
                batch.set(
                    userRef.collection("memberships").document(wsId),
                    mapOf(
                        "workspaceId" to wsId,
                        "workspaceName" to wsName,
                        "role" to "owner",
                        "joinedAt" to FieldValue.serverTimestamp()
                    )
                )
                batch.set(
                    userRef,
                    mapOf(
                        "uid" to user.uid,
                        "displayName" to displayName,
                        "email" to email,
                        "activeWorkspaceId" to wsId,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            return wsId
        }

        val wsId = newId("ws")
        val inviteCode = newInviteCode()
        val wsName = "Main Pump Station"

        db.collection("workspaces").document(wsId).set(
            mapOf(
                "id" to wsId,
                "name" to wsName,
                "ownerUid" to user.uid,
                "memberUids" to listOf(user.uid),
                "hourlyRate" to 100.0,
                "inviteCode" to inviteCode,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()

        db.runBatch { batch ->
            batch.set(
                db.collection("workspaceInvites").document(inviteCode),
                mapOf(
                    "inviteCode" to inviteCode,
                    "workspaceId" to wsId,
                    "workspaceName" to wsName,
                    "ownerUid" to user.uid,
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                db.collection("workspaces").document(wsId).collection("members").document(user.uid),
                mapOf(
                    "uid" to user.uid,
                    "displayName" to displayName,
                    "email" to email,
                    "role" to "owner",
                    "inviteCodeUsed" to inviteCode,
                    "ownerUid" to user.uid,
                    "memberUids" to listOf(user.uid),
                    "joinedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                db.collection("workspaces").document(wsId).collection("motorState").document("current"),
                mapOf(
                    "status" to "idle",
                    "sessionId" to null,
                    "farmerId" to null,
                    "farmerName" to null,
                    "farmId" to null,
                    "farmName" to null,
                    "startedAtMs" to null,
                    "pausedAtMs" to null,
                    "accumulatedPausedMs" to 0L,
                    "hourlyRateAtStart" to 0.0,
                    "startedByUid" to null,
                    "startedByDeviceId" to null,
                    "startedByDeviceName" to null,
                    "ownerUid" to user.uid,
                    "memberUids" to listOf(user.uid),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                userRef.collection("memberships").document(wsId),
                mapOf(
                    "workspaceId" to wsId,
                    "workspaceName" to wsName,
                    "role" to "owner",
                    "joinedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                userRef,
                mapOf(
                    "uid" to user.uid,
                    "displayName" to displayName,
                    "email" to email,
                    "activeWorkspaceId" to wsId,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }.await()

        return wsId
    }

    suspend fun joinWorkspaceByCode(rawCode: String, user: FirebaseUser): String {
        val code = rawCode.trim().uppercase(Locale.US)
        require(code.matches(Regex("^[A-Z0-9]{6}$"))) { "Enter a 6-character invite code." }
        val inviteSnap = db.collection("workspaceInvites").document(code).get().await()
        require(inviteSnap.exists()) { "Invite code not found." }

        val wsId = inviteSnap.getString("workspaceId") ?: error("Missing workspaceId")
        val wsName = inviteSnap.getString("workspaceName") ?: "Pump Station"
        val ownerUid = inviteSnap.getString("ownerUid") ?: error("Missing ownerUid")

        if (ownerUid == user.uid) {
            db.collection("users").document(user.uid).update(
                mapOf("activeWorkspaceId" to wsId, "updatedAt" to FieldValue.serverTimestamp())
            ).await()
            return wsId
        }

        val displayName = (user.displayName ?: user.email?.substringBefore("@") ?: "Operator").take(100)
        val email = (user.email ?: "").take(150)

        db.runBatch { batch ->
            batch.set(
                db.collection("workspaces").document(wsId).collection("members").document(user.uid),
                mapOf(
                    "uid" to user.uid,
                    "displayName" to displayName,
                    "email" to email,
                    "role" to "operator",
                    "inviteCodeUsed" to code,
                    "ownerUid" to ownerUid,
                    "memberUids" to listOf(ownerUid, user.uid),
                    "joinedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.update(
                db.collection("workspaces").document(wsId),
                mapOf(
                    "memberUids" to com.google.firebase.firestore.FieldValue.arrayUnion(user.uid),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                db.collection("users").document(user.uid).collection("memberships").document(wsId),
                mapOf(
                    "workspaceId" to wsId,
                    "workspaceName" to wsName,
                    "role" to "operator",
                    "joinedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.update(
                db.collection("users").document(user.uid),
                mapOf("activeWorkspaceId" to wsId, "updatedAt" to FieldValue.serverTimestamp())
            )
        }.await()

        return wsId
    }

    suspend fun registerDevice(workspace: Workspace, user: FirebaseUser, deviceId: String, deviceName: String) {
        val ref = db.collection("workspaces").document(workspace.id).collection("devices").document(deviceId)
        val operatorName = (user.displayName ?: user.email?.substringBefore("@") ?: "Operator").take(100)
        val snap = ref.get().await()
        if (snap.exists()) {
            ref.update(
                mapOf(
                    "deviceName" to deviceName.take(80),
                    "operatorName" to operatorName,
                    "memberUids" to workspace.memberUids,
                    "lastActiveAt" to FieldValue.serverTimestamp()
                )
            ).await()
        } else {
            ref.set(
                mapOf(
                    "id" to deviceId,
                    "deviceName" to deviceName.take(80),
                    "operatorUid" to user.uid,
                    "operatorName" to operatorName,
                    "ownerUid" to workspace.ownerUid,
                    "memberUids" to workspace.memberUids,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "lastActiveAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }
    }

    fun observeWorkspace(wsId: String): Flow<Pair<Workspace?, SyncStatus>> = callbackFlow {
        val reg = db.collection("workspaces").document(wsId)
            .addSnapshotListener(MetadataChanges.INCLUDE) { snap, err ->
                if (err != null) return@addSnapshotListener
                val ws = snap?.toObject(Workspace::class.java)
                val status = when {
                    snap?.metadata?.hasPendingWrites() == true && snap.metadata.isFromCache -> SyncStatus.OFFLINE_QUEUED
                    snap?.metadata?.hasPendingWrites() == true -> SyncStatus.SYNCING
                    snap?.metadata?.isFromCache == true -> SyncStatus.OFFLINE
                    else -> SyncStatus.SYNCED
                }
                trySend(ws to status)
            }
        awaitClose { reg.remove() }
    }

    fun observeMotorState(wsId: String): Flow<MotorState?> = callbackFlow {
        val reg = db.collection("workspaces").document(wsId)
            .collection("motorState").document("current")
            .addSnapshotListener(MetadataChanges.INCLUDE) { snap, _ ->
                trySend(snap?.toObject(MotorState::class.java))
            }
        awaitClose { reg.remove() }
    }

    fun observeFarmers(wsId: String, uid: String): Flow<List<Farmer>> = callbackFlow {
        val reg = db.collection("workspaces").document(wsId).collection("farmers")
            .whereArrayContains("memberUids", uid)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.mapNotNull { it.toObject(Farmer::class.java) } ?: emptyList()
                trySend(list.sortedBy { it.name })
            }
        awaitClose { reg.remove() }
    }

    fun observeFarms(wsId: String, uid: String): Flow<List<Farm>> = callbackFlow {
        val reg = db.collection("workspaces").document(wsId).collection("farms")
            .whereArrayContains("memberUids", uid)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.mapNotNull { it.toObject(Farm::class.java) } ?: emptyList()
                trySend(list.sortedBy { it.name })
            }
        awaitClose { reg.remove() }
    }

    fun observeSessions(wsId: String, uid: String): Flow<List<MotorSession>> = callbackFlow {
        val reg = db.collection("workspaces").document(wsId).collection("sessions")
            .whereArrayContains("memberUids", uid)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.mapNotNull { it.toObject(MotorSession::class.java) } ?: emptyList()
                trySend(list.sortedByDescending { it.startTimeMs })
            }
        awaitClose { reg.remove() }
    }

    suspend fun startMotor(
        workspace: Workspace,
        farmer: Farmer,
        farm: Farm,
        uid: String,
        deviceId: String,
        deviceName: String
    ) {
        val motorRef = db.collection("workspaces").document(workspace.id)
            .collection("motorState").document("current")
        val sessionId = newId("ses")
        val nowMs = System.currentTimeMillis()

        db.runTransaction { tx ->
            val snap = tx.get(motorRef)
            val currentStatus = snap.getString("status") ?: "idle"
            if (currentStatus != "idle") {
                val activeFarmer = snap.getString("farmerName") ?: "another farmer"
                val activeDevice = snap.getString("startedByDeviceName") ?: "another phone"
                throw IllegalStateException("Motor is already $currentStatus for $activeFarmer on $activeDevice.")
            }
            tx.update(
                motorRef,
                mapOf(
                    "status" to "running",
                    "sessionId" to sessionId,
                    "farmerId" to farmer.id,
                    "farmerName" to farmer.name,
                    "farmId" to farm.id,
                    "farmName" to farm.name,
                    "startedAtMs" to nowMs,
                    "pausedAtMs" to null,
                    "accumulatedPausedMs" to 0L,
                    "hourlyRateAtStart" to workspace.hourlyRate,
                    "startedByUid" to uid,
                    "startedByDeviceId" to deviceId,
                    "startedByDeviceName" to deviceName,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }.await()
    }

    suspend fun pauseMotor(workspaceId: String) {
        db.collection("workspaces").document(workspaceId)
            .collection("motorState").document("current")
            .update(
                mapOf(
                    "status" to "paused",
                    "pausedAtMs" to System.currentTimeMillis(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }

    suspend fun resumeMotor(workspaceId: String, state: MotorState) {
        val nowMs = System.currentTimeMillis()
        val delta = state.pausedAtMs?.let { max(0L, nowMs - it) } ?: 0L
        db.collection("workspaces").document(workspaceId)
            .collection("motorState").document("current")
            .update(
                mapOf(
                    "status" to "running",
                    "pausedAtMs" to null,
                    "accumulatedPausedMs" to state.accumulatedPausedMs + delta,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }

    suspend fun stopMotor(
        workspace: Workspace,
        state: MotorState,
        uid: String,
        deviceName: String
    ) {
        val sessionId = state.sessionId ?: return
        val startedAtMs = state.startedAtMs ?: return
        val stopTimeMs = System.currentTimeMillis()
        val extraPaused = if (state.status == "paused" && state.pausedAtMs != null) {
            max(0L, stopTimeMs - state.pausedAtMs)
        } else 0L
        val totalPausedMs = state.accumulatedPausedMs + extraPaused
        val activeMs = max(0L, (stopTimeMs - startedAtMs) - totalPausedMs)
        val billableMinutes = (activeMs / 60000.0).roundToInt()
        val pausedMinutes = (totalPausedMs / 60000.0).roundToInt()
        val rate = workspace.hourlyRate
        val chargeAmount = BillingFormatter.calculateCharge(billableMinutes.toDouble(), rate)

        val motorRef = db.collection("workspaces").document(workspace.id)
            .collection("motorState").document("current")
        val sessionRef = db.collection("workspaces").document(workspace.id)
            .collection("sessions").document(sessionId)

        db.runBatch { batch ->
            batch.update(
                motorRef,
                mapOf(
                    "status" to "idle",
                    "sessionId" to null,
                    "farmerId" to null,
                    "farmerName" to null,
                    "farmId" to null,
                    "farmName" to null,
                    "startedAtMs" to null,
                    "pausedAtMs" to null,
                    "accumulatedPausedMs" to 0L,
                    "hourlyRateAtStart" to 0.0,
                    "startedByUid" to null,
                    "startedByDeviceId" to null,
                    "startedByDeviceName" to null,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                sessionRef,
                mapOf(
                    "id" to sessionId,
                    "farmerId" to state.farmerId,
                    "farmerName" to state.farmerName,
                    "farmId" to state.farmId,
                    "farmName" to state.farmName,
                    "date" to toLocalDate(startedAtMs),
                    "startTimeMs" to startedAtMs,
                    "stopTimeMs" to stopTimeMs,
                    "pausedMinutes" to pausedMinutes,
                    "pausedMs" to totalPausedMs,
                    "billableMinutes" to billableMinutes,
                    "hourlyRateSnapshot" to rate,
                    "chargeAmount" to chargeAmount,
                    "source" to "live",
                    "notes" to "",
                    "loggedByUid" to uid,
                    "loggedByDeviceName" to deviceName,
                    "ownerUid" to workspace.ownerUid,
                    "memberUids" to workspace.memberUids,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }.await()
    }

    suspend fun addFarmerAndFarm(workspace: Workspace, name: String, mobile: String, farmName: String) {
        val farmerId = newId("frm")
        db.collection("workspaces").document(workspace.id).collection("farmers").document(farmerId)
            .set(
                mapOf(
                    "id" to farmerId,
                    "name" to name.trim().take(100),
                    "mobile" to mobile.trim().take(20),
                    "ownerUid" to workspace.ownerUid,
                    "memberUids" to workspace.memberUids,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()

        if (farmName.isNotBlank()) {
            addFarm(workspace, farmerId, farmName)
        }
    }

    suspend fun addFarm(workspace: Workspace, farmerId: String, farmName: String) {
        val farmId = newId("plot")
        db.collection("workspaces").document(workspace.id).collection("farms").document(farmId)
            .set(
                mapOf(
                    "id" to farmId,
                    "farmerId" to farmerId,
                    "name" to farmName.trim().take(100),
                    "ownerUid" to workspace.ownerUid,
                    "memberUids" to workspace.memberUids,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }

    suspend fun deleteFarmer(workspaceId: String, farmerId: String, farms: List<Farm>) {
        db.runBatch { batch ->
            farms.filter { it.farmerId == farmerId }.forEach { farm ->
                batch.delete(db.collection("workspaces").document(workspaceId).collection("farms").document(farm.id))
            }
            batch.delete(db.collection("workspaces").document(workspaceId).collection("farmers").document(farmerId))
        }.await()
    }

    suspend fun saveManualSession(
        workspace: Workspace,
        farmer: Farmer,
        farm: Farm,
        startTimeMs: Long,
        stopTimeMs: Long,
        pausedMinutes: Int,
        notes: String,
        uid: String,
        deviceName: String
    ) {
        require(stopTimeMs >= startTimeMs) { "Stop time must be after start time." }
        val totalMins = ((stopTimeMs - startTimeMs) / 60000.0).roundToInt()
        val cleanPaused = max(0, pausedMinutes)
        require(cleanPaused <= totalMins) { "Paused minutes cannot exceed total run." }
        val billableMinutes = max(0, totalMins - cleanPaused)
        val rate = workspace.hourlyRate
        val charge = BillingFormatter.calculateCharge(billableMinutes.toDouble(), rate)
        val sessionId = newId("ses")

        db.collection("workspaces").document(workspace.id).collection("sessions").document(sessionId)
            .set(
                mapOf(
                    "id" to sessionId,
                    "farmerId" to farmer.id,
                    "farmerName" to farmer.name,
                    "farmId" to farm.id,
                    "farmName" to farm.name,
                    "date" to toLocalDate(startTimeMs),
                    "startTimeMs" to startTimeMs,
                    "stopTimeMs" to stopTimeMs,
                    "pausedMinutes" to cleanPaused,
                    "pausedMs" to cleanPaused * 60000L,
                    "billableMinutes" to billableMinutes,
                    "hourlyRateSnapshot" to rate,
                    "chargeAmount" to charge,
                    "source" to "manual",
                    "notes" to notes.trim().take(300),
                    "loggedByUid" to uid,
                    "loggedByDeviceName" to deviceName,
                    "ownerUid" to workspace.ownerUid,
                    "memberUids" to workspace.memberUids,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }

    suspend fun updateSession(
        workspaceId: String,
        existing: MotorSession,
        farmer: Farmer,
        farm: Farm,
        startTimeMs: Long,
        stopTimeMs: Long,
        pausedMinutes: Int,
        notes: String
    ) {
        require(stopTimeMs >= startTimeMs) { "Stop time must be after start time." }
        val totalMins = ((stopTimeMs - startTimeMs) / 60000.0).roundToInt()
        val cleanPaused = max(0, pausedMinutes)
        require(cleanPaused <= totalMins) { "Paused minutes cannot exceed total run." }
        val billableMinutes = max(0, totalMins - cleanPaused)
        val charge = BillingFormatter.calculateCharge(billableMinutes.toDouble(), existing.hourlyRateSnapshot)

        db.collection("workspaces").document(workspaceId).collection("sessions").document(existing.id)
            .update(
                mapOf(
                    "farmerId" to farmer.id,
                    "farmerName" to farmer.name,
                    "farmId" to farm.id,
                    "farmName" to farm.name,
                    "date" to toLocalDate(startTimeMs),
                    "startTimeMs" to startTimeMs,
                    "stopTimeMs" to stopTimeMs,
                    "pausedMinutes" to cleanPaused,
                    "pausedMs" to cleanPaused * 60000L,
                    "billableMinutes" to billableMinutes,
                    "chargeAmount" to charge,
                    "notes" to notes.trim().take(300),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }

    suspend fun deleteSession(workspaceId: String, sessionId: String) {
        db.collection("workspaces").document(workspaceId).collection("sessions").document(sessionId)
            .delete().await()
    }

    suspend fun updateHourlyRate(workspaceId: String, newRate: Double) {
        db.collection("workspaces").document(workspaceId)
            .update(
                mapOf(
                    "hourlyRate" to newRate,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }
}
