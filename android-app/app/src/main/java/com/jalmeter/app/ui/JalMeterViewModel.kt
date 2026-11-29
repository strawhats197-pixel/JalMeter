package com.jalmeter.app.ui

import android.os.Build
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseUser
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
import java.util.UUID

class JalMeterViewModel : ViewModel() {
    private val repo = PumpRepository()
    private val deviceId = "and_${UUID.randomUUID().toString().take(12)}"
    private val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".take(80)

    private val _user = MutableStateFlow<FirebaseUser?>(repo.auth.currentUser)
    val user: StateFlow<FirebaseUser?> = _user.asStateFlow()

    private val _workspace = MutableStateFlow<Workspace?>(null)
    val workspace: StateFlow<Workspace?> = _workspace.asStateFlow()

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

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    private var syncJob: Job? = null

    init {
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
                _workspace.value = null
                _motorState.value = null
            }
        }
    }

    private fun startSync(firebaseUser: FirebaseUser) {
        syncJob?.cancel()
        syncJob = viewModelScope.launch {
            try {
                val wsId = repo.ensureWorkspace(firebaseUser)
                launch {
                    repo.observeWorkspace(wsId).collect { (ws, status) ->
                        _workspace.value = ws
                        _syncStatus.value = status
                    }
                }
                launch { repo.observeMotorState(wsId).collect { _motorState.value = it } }
                launch { repo.observeFarmers(wsId, firebaseUser.uid).collect { _farmers.value = it } }
                launch { repo.observeFarms(wsId, firebaseUser.uid).collect { _farms.value = it } }
                launch { repo.observeSessions(wsId, firebaseUser.uid).collect { _sessions.value = it } }
            } catch (e: Exception) {
                _error.value = e.message
            }
        }
    }

    fun startMotor(farmer: Farmer, farm: Farm) {
        val ws = _workspace.value ?: return
        val uid = _user.value?.uid ?: return
        viewModelScope.launch {
            try {
                _error.value = null
                repo.startMotor(ws, farmer, farm, uid, deviceId, deviceName)
            } catch (e: Exception) {
                _error.value = e.message
            }
        }
    }

    fun pauseMotor() {
        val ws = _workspace.value ?: return
        viewModelScope.launch { repo.pauseMotor(ws.id) }
    }

    fun resumeMotor() {
        val ws = _workspace.value ?: return
        val state = _motorState.value ?: return
        viewModelScope.launch { repo.resumeMotor(ws.id, state) }
    }

    fun stopMotor() {
        val ws = _workspace.value ?: return
        val state = _motorState.value ?: return
        val uid = _user.value?.uid ?: return
        viewModelScope.launch { repo.stopMotor(ws, state, uid, deviceName) }
    }

    fun addFarmer(name: String, mobile: String, farmName: String) {
        val ws = _workspace.value ?: return
        viewModelScope.launch { repo.addFarmerAndFarm(ws, name, mobile, farmName) }
    }

    fun updateRate(rate: Double) {
        val ws = _workspace.value ?: return
        viewModelScope.launch { repo.updateHourlyRate(ws.id, rate) }
    }

    fun signOut() {
        repo.auth.signOut()
    }
}
