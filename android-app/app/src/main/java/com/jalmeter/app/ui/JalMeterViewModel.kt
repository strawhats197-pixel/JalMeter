package com.jalmeter.app.ui

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.provider.Settings
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.jalmeter.app.data.PumpRepository
import com.jalmeter.app.model.Farm
import com.jalmeter.app.model.Farmer
import com.jalmeter.app.model.MotorSession
import com.jalmeter.app.model.MotorState
import com.jalmeter.app.model.SyncStatus
import com.jalmeter.app.model.Workspace
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class JalMeterViewModel(application: Application) : AndroidViewModel(application) {
    private val repo = PumpRepository()

    private val deviceId: String = run {
        val androidId = Settings.Secure.getString(
            application.contentResolver,
            Settings.Secure.ANDROID_ID
        ) ?: "unknown"
        "and_${androidId.take(12)}"
    }
    private val deviceName: String = "${Build.MANUFACTURER} ${Build.MODEL}"
        .replaceFirstChar { it.uppercase() }
        .take(80)

    private val _user = MutableStateFlow<FirebaseUser?>(repo.auth.currentUser)
    val user: StateFlow<FirebaseUser?> = _user.asStateFlow()

    private val _workspace = MutableStateFlow<Workspace?>(null)
    val workspace: StateFlow<Workspace?> = _workspace.asStateFlow()

    private val _firestoreSyncStatus = MutableStateFlow(SyncStatus.SYNCING)
    private val _isOnline = MutableStateFlow(checkOnline(application))

    private val _syncStatus = MutableStateFlow(SyncStatus.SYNCING)
    val syncStatus: StateFlow<SyncStatus> = _syncStatus.asStateFlow()

    private val _motorState = MutableStateFlow<MotorState?>(null)
    val motorState: StateFlow<MotorState?> = _motorState.asStateFlow()

    private val _farmers = MutableStateFlow<List<Farmer>>(emptyList())
    val farmers: StateFlow<List<Farmer>> = _farmers.asStateFlow()

    private val _farms = MutableStateFlow<List<Farm>>(emptyList())
    val farms: StateFlow<List<Farm>> = _farms.asStateFlow()

    private val _sessions = MutableStateFlow<List<MotorSession>>(emptyList())
    val sessions: StateFlow<List<MotorSession>> = _sessions.asStateFlow()

    private val _nowMs = MutableStateFlow(System.currentTimeMillis())
    val nowMs: StateFlow<Long> = _nowMs.asStateFlow()

    private val _isBusy = MutableStateFlow(false)
    val isBusy: StateFlow<Boolean> = _isBusy.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    private val _notice = MutableStateFlow<String?>(null)
    val notice: StateFlow<String?> = _notice.asStateFlow()

    private var syncJob: Job? = null
    private var registeredWorkspaceId: String? = null

    private val connectivityManager =
        application.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            _isOnline.value = true
            recomputeSyncStatus()
        }

        override fun onLost(network: Network) {
            _isOnline.value = checkOnline(getApplication())
            recomputeSyncStatus()
        }
    }

    init {
        try {
            connectivityManager.registerDefaultNetworkCallback(networkCallback)
        } catch (_: Exception) {
        }

        viewModelScope.launch {
            while (true) {
                _nowMs.value = System.currentTimeMillis()
                delay(1000L)
            }
        }

        repo.auth.addAuthStateListener { firebaseAuth ->
            val current = firebaseAuth.currentUser
            _user.value = current
            if (current != null) {
                startSync(current)
            } else {
                syncJob?.cancel()
                registeredWorkspaceId = null
                _workspace.value = null
                _motorState.value = null
                _farmers.value = emptyList()
                _farms.value = emptyList()
                _sessions.value = emptyList()
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        try {
            connectivityManager.unregisterNetworkCallback(networkCallback)
        } catch (_: Exception) {
        }
    }

    private fun checkOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun recomputeSyncStatus() {
        val fs = _firestoreSyncStatus.value
        val online = _isOnline.value
        _syncStatus.value = when {
            !online && (fs == SyncStatus.OFFLINE_QUEUED || fs == SyncStatus.SYNCING) -> SyncStatus.OFFLINE_QUEUED
            !online -> SyncStatus.OFFLINE
            else -> fs
        }
    }

    private fun startSync(firebaseUser: FirebaseUser) {
        syncJob?.cancel()
        syncJob = viewModelScope.launch {
            try {
                _error.value = null
                val wsId = repo.ensureWorkspace(firebaseUser)
                launch {
                    repo.observeWorkspace(wsId).collect { (ws, status) ->
                        _workspace.value = ws
                        _firestoreSyncStatus.value = status
                        recomputeSyncStatus()
                        if (ws != null && registeredWorkspaceId != ws.id) {
                            registeredWorkspaceId = ws.id
                            launch {
                                try {
                                    repo.registerDevice(ws, firebaseUser, deviceId, deviceName)
                                } catch (_: Exception) {
                                }
                            }
                        }
                    }
                }
                launch { repo.observeMotorState(wsId).collect { _motorState.value = it } }
                launch { repo.observeFarmers(wsId, firebaseUser.uid).collect { _farmers.value = it } }
                launch { repo.observeFarms(wsId, firebaseUser.uid).collect { _farms.value = it } }
                launch { repo.observeSessions(wsId, firebaseUser.uid).collect { _sessions.value = it } }
            } catch (e: Exception) {
                _error.value = e.message ?: "Failed to sync workspace."
            }
        }
    }

    fun signInWithGoogleIdToken(idToken: String) {
        viewModelScope.launch {
            _isBusy.value = true
            _error.value = null
            try {
                val cred = GoogleAuthProvider.getCredential(idToken, null)
                repo.auth.signInWithCredential(cred).await()
            } catch (e: Exception) {
                _error.value = e.message ?: "Google Sign-In failed."
            } finally {
                _isBusy.value = false
            }
        }
    }

    fun reportError(message: String) {
        _error.value = message
    }

    fun clearMessages() {
        _error.value = null
        _notice.value = null
    }

    fun joinWorkspace(code: String) {
        val current = _user.value ?: return
        viewModelScope.launch {
            _isBusy.value = true
            _error.value = null
            _notice.value = null
            try {
                repo.joinWorkspaceByCode(code, current)
                registeredWorkspaceId = null
                startSync(current)
                _notice.value = "Connected to shared workspace."
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not join workspace."
            } finally {
                _isBusy.value = false
            }
        }
    }

    fun startMotor(farmer: Farmer, farm: Farm) {
        val ws = _workspace.value ?: return
        val uid = _user.value?.uid ?: return
        viewModelScope.launch {
            _isBusy.value = true
            _error.value = null
            try {
                repo.startMotor(ws, farmer, farm, uid, deviceId, deviceName)
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not start motor."
            } finally {
                _isBusy.value = false
            }
        }
    }

    fun pauseMotor() {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.pauseMotor(ws.id)
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not pause motor."
            }
        }
    }

    fun resumeMotor() {
        val ws = _workspace.value ?: return
        val state = _motorState.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.resumeMotor(ws.id, state)
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not resume motor."
            }
        }
    }

    fun stopMotor() {
        val ws = _workspace.value ?: return
        val state = _motorState.value ?: return
        val uid = _user.value?.uid ?: return
        viewModelScope.launch {
            _isBusy.value = true
            _error.value = null
            try {
                repo.stopMotor(ws, state, uid, deviceName)
                _notice.value = "Session saved."
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not stop motor."
            } finally {
                _isBusy.value = false
            }
        }
    }

    fun addFarmer(name: String, mobile: String, farmName: String) {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.addFarmerAndFarm(ws, name, mobile, farmName)
                _notice.value = "Farmer added."
            } catch (e: Exception) {
                _error.value = e.message ?: "Failed to add farmer."
            }
        }
    }

    fun addFarm(farmerId: String, farmName: String) {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.addFarm(ws, farmerId, farmName)
                _notice.value = "Farm added."
            } catch (e: Exception) {
                _error.value = e.message ?: "Failed to add farm."
            }
        }
    }

    fun deleteFarmer(farmerId: String) {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.deleteFarmer(ws.id, farmerId, _farms.value)
                _notice.value = "Farmer removed."
            } catch (e: Exception) {
                _error.value = e.message ?: "Failed to remove farmer."
            }
        }
    }

    fun saveManualSession(
        farmer: Farmer,
        farm: Farm,
        startTimeMs: Long,
        stopTimeMs: Long,
        pausedMinutes: Int,
        notes: String
    ) {
        val ws = _workspace.value ?: return
        val uid = _user.value?.uid ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.saveManualSession(ws, farmer, farm, startTimeMs, stopTimeMs, pausedMinutes, notes, uid, deviceName)
                _notice.value = "Manual session saved."
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not save session."
            }
        }
    }

    fun updateSession(
        existing: MotorSession,
        farmer: Farmer,
        farm: Farm,
        startTimeMs: Long,
        stopTimeMs: Long,
        pausedMinutes: Int,
        notes: String
    ) {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.updateSession(ws.id, existing, farmer, farm, startTimeMs, stopTimeMs, pausedMinutes, notes)
                _notice.value = "Session updated."
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not update session."
            }
        }
    }

    fun deleteSession(sessionId: String) {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.deleteSession(ws.id, sessionId)
                _notice.value = "Session deleted."
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not delete session."
            }
        }
    }

    fun updateRate(rate: Double) {
        val ws = _workspace.value ?: return
        viewModelScope.launch {
            _error.value = null
            try {
                repo.updateHourlyRate(ws.id, rate)
                _notice.value = "Hourly rate updated."
            } catch (e: Exception) {
                _error.value = e.message ?: "Failed to update rate."
            }
        }
    }

    fun signOut() {
        repo.auth.signOut()
    }
}
