package com.jalmeter.app.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Assessment
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.WaterDrop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialException
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.jalmeter.app.model.BillingFormatter
import com.jalmeter.app.model.Farm
import com.jalmeter.app.model.Farmer
import com.jalmeter.app.model.MotorSession
import com.jalmeter.app.model.MotorState
import com.jalmeter.app.model.SyncStatus
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

private const val DEFAULT_WEB_CLIENT_ID =
    "328453539320-mh717v6o5sj5fcj2n91dd3m755p6nrhn.apps.googleusercontent.com"

private val Emerald = Color(0xFF059669)
private val EmeraldSoft = Color(0xFFECFDF5)
private val Amber = Color(0xFFD97706)
private val AmberSoft = Color(0xFFFFFBEB)
private val Danger = Color(0xFFDC2626)
private val DangerSoft = Color(0xFFFEF2F2)
private val SlateDark = Color(0xFF0F172A)
private val SlateMuted = Color(0xFF64748B)
private val SurfaceBg = Color(0xFFF8FAFC)

private val JalMeterColorScheme = lightColorScheme(
    primary = Emerald,
    onPrimary = Color.White,
    secondary = Amber,
    background = SurfaceBg,
    surface = Color.White,
    onSurface = SlateDark,
    error = Danger
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = JalMeterColorScheme) {
                JalMeterScreen()
            }
        }
    }
}

private fun formatDateStr(ms: Long): String =
    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(ms))

private fun formatTimeStr(ms: Long): String =
    SimpleDateFormat("hh:mm a", Locale.US).format(Date(ms))

private fun format24hStr(ms: Long): String =
    SimpleDateFormat("HH:mm", Locale.US).format(Date(ms))

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JalMeterScreen(vm: JalMeterViewModel = viewModel()) {
    val user by vm.user.collectAsStateWithLifecycle()
    val workspace by vm.workspace.collectAsStateWithLifecycle()
    val syncStatus by vm.syncStatus.collectAsStateWithLifecycle()
    val motorState by vm.motorState.collectAsStateWithLifecycle()
    val farmers by vm.farmers.collectAsStateWithLifecycle()
    val farms by vm.farms.collectAsStateWithLifecycle()
    val sessions by vm.sessions.collectAsStateWithLifecycle()
    val nowMs by vm.nowMs.collectAsStateWithLifecycle()
    val isBusy by vm.isBusy.collectAsStateWithLifecycle()
    val error by vm.error.collectAsStateWithLifecycle()
    val notice by vm.notice.collectAsStateWithLifecycle()

    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showSessionModal by remember { mutableStateOf(false) }
    var editingSession by remember { mutableStateOf<MotorSession?>(null) }
    var deletingSession by remember { mutableStateOf<MotorSession?>(null) }

    if (user == null) {
        SignInScreen(
            isBusy = isBusy,
            error = error,
            onGoogleSignIn = {
                scope.launch {
                    try {
                        val cm = CredentialManager.create(context)
                        val googleIdOption = GetGoogleIdOption.Builder()
                            .setFilterByAuthorizedAccounts(false)
                            .setServerClientId(DEFAULT_WEB_CLIENT_ID)
                            .setAutoSelectEnabled(false)
                            .build()
                        val request = GetCredentialRequest.Builder()
                            .addCredentialOption(googleIdOption)
                            .build()
                        val result = cm.getCredential(context = context, request = request)
                        val credential = GoogleIdTokenCredential.createFrom(result.credential.data)
                        vm.signInWithGoogleIdToken(credential.idToken)
                    } catch (e: GetCredentialException) {
                        vm.reportError(e.message ?: "Google Sign-In was cancelled or failed.")
                    } catch (e: Exception) {
                        vm.reportError(e.message ?: "Unable to sign in with Google.")
                    }
                }
            }
        )
        return
    }

    Scaffold(
        containerColor = SurfaceBg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White),
                title = {
                    Column {
                        Text(
                            text = workspace?.name ?: "JalMeter",
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = user?.email ?: "",
                            fontSize = 11.sp,
                            color = SlateMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                },
                actions = {
                    SyncStatusBadge(status = syncStatus)
                    Spacer(Modifier.width(12.dp))
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Rounded.WaterDrop, contentDescription = "Motor") },
                    label = { Text("Motor") }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Rounded.Person, contentDescription = "Farmers") },
                    label = { Text("Farmers") }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Rounded.Assessment, contentDescription = "Reports") },
                    label = { Text("Reports") }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Rounded.Settings, contentDescription = "Settings") },
                    label = { Text("Settings") }
                )
            }
        },
        floatingActionButton = {
            if (selectedTab == 0 && (motorState == null || motorState?.status == "idle") && farmers.isNotEmpty()) {
                FloatingActionButton(
                    onClick = {
                        editingSession = null
                        showSessionModal = true
                    },
                    containerColor = SlateDark,
                    contentColor = Color.White
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = "Add past session")
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
        ) {
            if (error != null) {
                Surface(
                    color = DangerSoft,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Danger.copy(alpha = 0.3f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(error!!, color = Danger, fontSize = 13.sp, modifier = Modifier.weight(1f))
                        TextButton(onClick = { vm.clearMessages() }) { Text("Dismiss") }
                    }
                }
            }
            if (notice != null) {
                Surface(
                    color = EmeraldSoft,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Emerald.copy(alpha = 0.3f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(notice!!, color = Emerald, fontSize = 13.sp, modifier = Modifier.weight(1f))
                        TextButton(onClick = { vm.clearMessages() }) { Text("OK") }
                    }
                }
            }

            when (selectedTab) {
                0 -> MotorTab(
                    motorState = motorState,
                    farmers = farmers,
                    farms = farms,
                    sessions = sessions,
                    hourlyRate = workspace?.hourlyRate ?: 100.0,
                    nowMs = nowMs,
                    isBusy = isBusy,
                    onStartMotor = { farmer, farm -> vm.startMotor(farmer, farm) },
                    onPauseMotor = { vm.pauseMotor() },
                    onResumeMotor = { vm.resumeMotor() },
                    onStopMotor = { vm.stopMotor() },
                    onGoToFarmers = { selectedTab = 1 },
                    onAddManualSession = {
                        editingSession = null
                        showSessionModal = true
                    },
                    onEditSession = { s ->
                        editingSession = s
                        showSessionModal = true
                    },
                    onDeleteSession = { s -> deletingSession = s }
                )

                1 -> FarmersTab(
                    farmers = farmers,
                    farms = farms,
                    onAddFarmer = { name, mobile, farmName -> vm.addFarmer(name, mobile, farmName) },
                    onAddFarm = { farmerId, farmName -> vm.addFarm(farmerId, farmName) },
                    onDeleteFarmer = { farmerId -> vm.deleteFarmer(farmerId) }
                )

                2 -> ReportsTab(
                    farmers = farmers,
                    farms = farms,
                    sessions = sessions,
                    onEditSession = { s ->
                        editingSession = s
                        showSessionModal = true
                    },
                    onDeleteSession = { s -> deletingSession = s }
                )

                3 -> SettingsTab(
                    hourlyRate = workspace?.hourlyRate ?: 100.0,
                    inviteCode = workspace?.inviteCode ?: "",
                    isBusy = isBusy,
                    onUpdateRate = { rate -> vm.updateRate(rate) },
                    onJoinWorkspace = { code -> vm.joinWorkspace(code) },
                    onSignOut = { vm.signOut() }
                )
            }
        }
    }

    if (showSessionModal) {
        SessionEditorDialog(
            farmers = farmers,
            farms = farms,
            existing = editingSession,
            currentRate = workspace?.hourlyRate ?: 100.0,
            onDismiss = { showSessionModal = false },
            onSave = { farmer, farm, startMs, stopMs, pausedMins, notes ->
                val ex = editingSession
                if (ex == null) {
                    vm.saveManualSession(farmer, farm, startMs, stopMs, pausedMins, notes)
                } else {
                    vm.updateSession(ex, farmer, farm, startMs, stopMs, pausedMins, notes)
                }
                showSessionModal = false
            }
        )
    }

    val toDelete = deletingSession
    if (toDelete != null) {
        AlertDialog(
            onDismissRequest = { deletingSession = null },
            title = { Text("Delete Session?") },
            text = {
                Text("Remove ${toDelete.farmerName} · ${toDelete.farmName} (${BillingFormatter.formatDuration(toDelete.billableMinutes)}, ${BillingFormatter.formatRupees(toDelete.chargeAmount)})? Reports and totals will update immediately.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.deleteSession(toDelete.id)
                        deletingSession = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Danger)
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { deletingSession = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun SignInScreen(
    isBusy: Boolean,
    error: String?,
    onGoogleSignIn: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(SurfaceBg)
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Surface(
                    color = EmeraldSoft,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.size(64.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Rounded.WaterDrop,
                            contentDescription = null,
                            tint = Emerald,
                            modifier = Modifier.size(34.dp)
                        )
                    }
                }
                Spacer(Modifier.height(16.dp))
                Text("JalMeter", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = SlateDark)
                Spacer(Modifier.height(6.dp))
                Text(
                    "Water pump usage & farmer billing logger",
                    fontSize = 14.sp,
                    color = SlateMuted
                )
                Spacer(Modifier.height(20.dp))
                Text(
                    "Sign in with Google to sync motor lock, farmers, and billing logs across all operator phones.",
                    fontSize = 13.sp,
                    color = SlateMuted
                )
                if (error != null) {
                    Spacer(Modifier.height(12.dp))
                    Text(error, color = Danger, fontSize = 13.sp)
                }
                Spacer(Modifier.height(24.dp))
                Button(
                    onClick = onGoogleSignIn,
                    enabled = !isBusy,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SlateDark)
                ) {
                    if (isBusy) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Text("Sign in with Google", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun SyncStatusBadge(status: SyncStatus) {
    val (label, bg, fg, icon) = when (status) {
        SyncStatus.SYNCED -> Quad("Synced", EmeraldSoft, Emerald, Icons.Rounded.CloudDone)
        SyncStatus.SYNCING -> Quad("Syncing...", AmberSoft, Amber, Icons.Rounded.Sync)
        SyncStatus.OFFLINE_QUEUED -> Quad("Offline - Changes queued", DangerSoft, Danger, Icons.Rounded.CloudOff)
        SyncStatus.OFFLINE -> Quad("Offline", DangerSoft, Danger, Icons.Rounded.CloudOff)
    }
    Surface(
        color = bg,
        shape = RoundedCornerShape(8.dp),
        border = BorderStroke(1.dp, fg.copy(alpha = 0.25f))
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(icon, contentDescription = null, tint = fg, modifier = Modifier.size(14.dp))
            Text(label, color = fg, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MotorTab(
    motorState: MotorState?,
    farmers: List<Farmer>,
    farms: List<Farm>,
    sessions: List<MotorSession>,
    hourlyRate: Double,
    nowMs: Long,
    isBusy: Boolean,
    onStartMotor: (Farmer, Farm) -> Unit,
    onPauseMotor: () -> Unit,
    onResumeMotor: () -> Unit,
    onStopMotor: () -> Unit,
    onGoToFarmers: () -> Unit,
    onAddManualSession: () -> Unit,
    onEditSession: (MotorSession) -> Unit,
    onDeleteSession: (MotorSession) -> Unit
) {
    val today = remember(nowMs / 60000L) { formatDateStr(nowMs) }
    val todaySessions = remember(sessions, today) { sessions.filter { it.date == today } }
    val isActive = motorState != null && motorState.status != "idle"

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            if (!isActive) {
                var selectedFarmerId by remember { mutableStateOf("") }
                var selectedFarmId by remember { mutableStateOf("") }

                LaunchedEffect(farmers) {
                    if (farmers.isNotEmpty() && farmers.none { it.id == selectedFarmerId }) {
                        selectedFarmerId = farmers.first().id
                    } else if (farmers.isEmpty()) {
                        selectedFarmerId = ""
                    }
                }
                val farmerFarms = remember(farms, selectedFarmerId) {
                    farms.filter { it.farmerId == selectedFarmerId }
                }
                LaunchedEffect(farmerFarms) {
                    if (farmerFarms.isNotEmpty() && farmerFarms.none { it.id == selectedFarmId }) {
                        selectedFarmId = farmerFarms.first().id
                    } else if (farmerFarms.isEmpty()) {
                        selectedFarmId = ""
                    }
                }

                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                ) {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Start Motor Run", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                            Text(
                                "${BillingFormatter.formatRupees(hourlyRate)}/hr",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Emerald
                            )
                        }
                        Spacer(Modifier.height(12.dp))

                        if (farmers.isEmpty()) {
                            Text(
                                "Add a farmer and at least one farm before logging motor usage.",
                                fontSize = 14.sp,
                                color = SlateMuted
                            )
                            Spacer(Modifier.height(12.dp))
                            Button(
                                onClick = onGoToFarmers,
                                modifier = Modifier.fillMaxWidth().height(48.dp)
                            ) {
                                Text("Add First Farmer")
                            }
                        } else {
                            Text("1. Select Farmer", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SlateMuted)
                            Spacer(Modifier.height(6.dp))
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                farmers.forEach { f ->
                                    FilterChip(
                                        selected = f.id == selectedFarmerId,
                                        onClick = { selectedFarmerId = f.id },
                                        label = { Text(f.name) }
                                    )
                                }
                            }
                            Spacer(Modifier.height(12.dp))
                            Text("2. Select Farm", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SlateMuted)
                            Spacer(Modifier.height(6.dp))
                            if (farmerFarms.isEmpty()) {
                                Text("No farms added for this farmer yet.", fontSize = 13.sp, color = Amber)
                                TextButton(onClick = onGoToFarmers) { Text("Add Farm in Farmers Tab") }
                            } else {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    farmerFarms.forEach { fm ->
                                        FilterChip(
                                            selected = fm.id == selectedFarmId,
                                            onClick = { selectedFarmId = fm.id },
                                            label = { Text(fm.name) }
                                        )
                                    }
                                }
                            }
                            Spacer(Modifier.height(16.dp))
                            Button(
                                onClick = {
                                    val farmer = farmers.find { it.id == selectedFarmerId }
                                    val farm = farmerFarms.find { it.id == selectedFarmId }
                                    if (farmer != null && farm != null) {
                                        onStartMotor(farmer, farm)
                                    }
                                },
                                enabled = !isBusy && selectedFarmerId.isNotEmpty() && selectedFarmId.isNotEmpty(),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(66.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Emerald)
                            ) {
                                Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(28.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("START MOTOR", fontSize = 19.sp, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.height(8.dp))
                            OutlinedButton(
                                onClick = onAddManualSession,
                                modifier = Modifier.fillMaxWidth().height(46.dp),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Log Forgotten Past Session")
                            }
                        }
                    }
                }
            } else {
                val state = motorState!!
                val startedAt = state.startedAtMs ?: nowMs
                val extraPausedMs = if (state.status == "paused" && state.pausedAtMs != null) {
                    max(0L, nowMs - state.pausedAtMs)
                } else 0L
                val totalPausedMs = state.accumulatedPausedMs + extraPausedMs
                val activeMs = max(0L, (nowMs - startedAt) - totalPausedMs)
                val billableMins = (activeMs / 60000.0).roundToInt()
                val pausedMins = (totalPausedMs / 60000.0).roundToInt()
                val estCharge = BillingFormatter.calculateCharge(billableMins.toDouble(), hourlyRate)
                val isPaused = state.status == "paused"

                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (isPaused) AmberSoft else EmeraldSoft
                    ),
                    border = BorderStroke(
                        2.dp,
                        if (isPaused) Amber.copy(alpha = 0.5f) else Emerald.copy(alpha = 0.5f)
                    )
                ) {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Text(
                            text = if (isPaused) "PAUSED — POWER CUT" else "MOTOR RUNNING (ACTIVE LOCK)",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isPaused) Amber else Emerald
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "${state.farmerName ?: ""} · ${state.farmName ?: ""}",
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            color = SlateDark
                        )
                        Text(
                            text = "Started ${formatTimeStr(startedAt)} on ${state.startedByDeviceName ?: "phone"}",
                            fontSize = 13.sp,
                            color = SlateMuted
                        )
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = BillingFormatter.formatStopwatch(activeMs),
                            style = TextStyle(
                                fontSize = 46.sp,
                                fontWeight = FontWeight.Bold,
                                color = SlateDark,
                                fontFeatureSettings = "tnum"
                            )
                        )
                        Spacer(Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            MetricMiniCard(
                                label = "Billable",
                                value = BillingFormatter.formatDuration(billableMins),
                                modifier = Modifier.weight(1f)
                            )
                            MetricMiniCard(
                                label = "Power Cut",
                                value = BillingFormatter.formatDuration(pausedMins),
                                modifier = Modifier.weight(1f)
                            )
                            MetricMiniCard(
                                label = "Est. Charge",
                                value = BillingFormatter.formatRupees(estCharge),
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Spacer(Modifier.height(16.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = { if (isPaused) onResumeMotor() else onPauseMotor() },
                                enabled = !isBusy,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(62.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isPaused) Emerald else Amber
                                )
                            ) {
                                Icon(
                                    imageVector = if (isPaused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                                    contentDescription = null
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = if (isPaused) "RESUME" else "POWER CUT",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                            }
                            Button(
                                onClick = onStopMotor,
                                enabled = !isBusy,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(62.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Danger)
                            ) {
                                Icon(Icons.Rounded.Stop, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text("STOP & SAVE", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            }
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Today's Runs (${todaySessions.size})", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Text(
                    BillingFormatter.formatRupees(todaySessions.sumOf { it.chargeAmount }),
                    fontWeight = FontWeight.Bold,
                    color = Emerald
                )
            }
        }

        if (todaySessions.isEmpty()) {
            item {
                Text("No completed sessions logged today.", fontSize = 14.sp, color = SlateMuted)
            }
        } else {
            items(todaySessions, key = { it.id }) { session ->
                SessionCard(
                    session = session,
                    onEdit = { onEditSession(session) },
                    onDelete = { onDeleteSession(session) }
                )
            }
        }
    }
}

@Composable
private fun MetricMiniCard(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        color = Color.White,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0))
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(label, fontSize = 11.sp, color = SlateMuted)
            Spacer(Modifier.height(2.dp))
            Text(value, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = SlateDark)
        }
    }
}

@Composable
private fun SessionCard(
    session: MotorSession,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0))
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        "${session.farmerName} · ${session.farmName}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        color = SlateDark
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        "${session.date} · ${formatTimeStr(session.startTimeMs)} – ${formatTimeStr(session.stopTimeMs)}",
                        fontSize = 12.sp,
                        color = SlateMuted
                    )
                }
                Text(
                    BillingFormatter.formatRupees(session.chargeAmount),
                    fontWeight = FontWeight.Bold,
                    fontSize = 17.sp,
                    color = Emerald
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        "Billable: ${BillingFormatter.formatDuration(session.billableMinutes)}" +
                            if (session.pausedMinutes > 0) " · Outage: ${BillingFormatter.formatDuration(session.pausedMinutes)}" else "",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        "Rate: ${BillingFormatter.formatRupees(session.hourlyRateSnapshot)}/hr · ${if (session.source == "manual") "Manual" else "Live"}",
                        fontSize = 11.sp,
                        color = SlateMuted
                    )
                }
                Row {
                    IconButton(onClick = onEdit) {
                        Icon(Icons.Rounded.Edit, contentDescription = "Edit session", tint = SlateDark)
                    }
                    IconButton(onClick = onDelete) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Delete session", tint = Danger)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FarmersTab(
    farmers: List<Farmer>,
    farms: List<Farm>,
    onAddFarmer: (String, String, String) -> Unit,
    onAddFarm: (String, String) -> Unit,
    onDeleteFarmer: (String) -> Unit
) {
    var showAddFarmer by remember { mutableStateOf(false) }
    var addFarmForFarmer by remember { mutableStateOf<Farmer?>(null) }
    var deleteConfirmFarmer by remember { mutableStateOf<Farmer?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Farmers (${farmers.size})", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Button(onClick = { showAddFarmer = true }) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Add Farmer")
                }
            }
        }

        if (farmers.isEmpty()) {
            item {
                Text("No farmers added yet. Tap Add Farmer to start.", color = SlateMuted)
            }
        } else {
            items(farmers, key = { it.id }) { farmer ->
                val farmerFarms = farms.filter { it.farmerId == farmer.id }
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(farmer.name, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                if (farmer.mobile.isNotBlank()) {
                                    Text(farmer.mobile, fontSize = 13.sp, color = SlateMuted)
                                }
                            }
                            IconButton(onClick = { deleteConfirmFarmer = farmer }) {
                                Icon(Icons.Rounded.Delete, contentDescription = "Delete farmer", tint = Danger)
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            farmerFarms.forEach { farm ->
                                Surface(
                                    color = SurfaceBg,
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, Color(0xFFCBD5E1))
                                ) {
                                    Text(
                                        farm.name,
                                        fontSize = 12.sp,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                    )
                                }
                            }
                            OutlinedButton(
                                onClick = { addFarmForFarmer = farmer },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Add Farm", fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddFarmer) {
        var name by remember { mutableStateOf("") }
        var mobile by remember { mutableStateOf("") }
        var farmName by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddFarmer = false },
            title = { Text("Add Farmer") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text("Farmer Name *") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = mobile,
                        onValueChange = { mobile = it },
                        label = { Text("Mobile Number") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = farmName,
                        onValueChange = { farmName = it },
                        label = { Text("First Farm Name *") },
                        placeholder = { Text("e.g. East Borewell") },
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onAddFarmer(name, mobile, farmName)
                        showAddFarmer = false
                    },
                    enabled = name.isNotBlank() && farmName.isNotBlank()
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showAddFarmer = false }) { Text("Cancel") }
            }
        )
    }

    val targetFarmer = addFarmForFarmer
    if (targetFarmer != null) {
        var farmName by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { addFarmForFarmer = null },
            title = { Text("Add Farm for ${targetFarmer.name}") },
            text = {
                OutlinedTextField(
                    value = farmName,
                    onValueChange = { farmName = it },
                    label = { Text("Farm Name / Plot") },
                    singleLine = true
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onAddFarm(targetFarmer.id, farmName)
                        addFarmForFarmer = null
                    },
                    enabled = farmName.isNotBlank()
                ) { Text("Add Farm") }
            },
            dismissButton = {
                TextButton(onClick = { addFarmForFarmer = null }) { Text("Cancel") }
            }
        )
    }

    val toDeleteFarmer = deleteConfirmFarmer
    if (toDeleteFarmer != null) {
        AlertDialog(
            onDismissRequest = { deleteConfirmFarmer = null },
            title = { Text("Delete ${toDeleteFarmer.name}?") },
            text = { Text("This deletes the farmer and their farm records. Historical billing sessions remain intact.") },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteFarmer(toDeleteFarmer.id)
                        deleteConfirmFarmer = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Danger)
                ) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { deleteConfirmFarmer = null }) { Text("Cancel") }
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReportsTab(
    farmers: List<Farmer>,
    farms: List<Farm>,
    sessions: List<MotorSession>,
    onEditSession: (MotorSession) -> Unit,
    onDeleteSession: (MotorSession) -> Unit
) {
    val context = LocalContext.current
    val today = remember { formatDateStr(System.currentTimeMillis()) }
    val monthStart = remember {
        val cal = Calendar.getInstance()
        cal.set(Calendar.DAY_OF_MONTH, 1)
        formatDateStr(cal.timeInMillis)
    }

    var selectedFarmerId by remember { mutableStateOf("ALL") }
    var selectedFarmId by remember { mutableStateOf("ALL") }
    var dateMode by remember { mutableStateOf("RANGE") } // RANGE | SINGLE | ALL
    var singleDate by remember { mutableStateOf(today) }
    var fromDate by remember { mutableStateOf(monthStart) }
    var toDate by remember { mutableStateOf(today) }

    val availableFarms = remember(farms, selectedFarmerId) {
        if (selectedFarmerId == "ALL") farms else farms.filter { it.farmerId == selectedFarmerId }
    }
    LaunchedEffect(selectedFarmerId) {
        if (selectedFarmerId != "ALL" && availableFarms.none { it.id == selectedFarmId }) {
            selectedFarmId = "ALL"
        }
    }

    val filtered = remember(sessions, selectedFarmerId, selectedFarmId, dateMode, singleDate, fromDate, toDate) {
        sessions.filter { s ->
            val farmerOk = selectedFarmerId == "ALL" || s.farmerId == selectedFarmerId
            val farmOk = selectedFarmId == "ALL" || s.farmId == selectedFarmId
            val dateOk = when (dateMode) {
                "SINGLE" -> s.date == singleDate
                "RANGE" -> s.date >= fromDate && s.date <= toDate
                else -> true
            }
            farmerOk && farmOk && dateOk
        }
    }

    val totalCharge = filtered.sumOf { it.chargeAmount }
    val totalBillableMins = filtered.sumOf { it.billableMinutes }
    val totalPausedMins = filtered.sumOf { it.pausedMinutes }

    fun pickDate(current: String, onPicked: (String) -> Unit) {
        val parts = current.split("-")
        val y = parts.getOrNull(0)?.toIntOrNull() ?: 2026
        val m = (parts.getOrNull(1)?.toIntOrNull() ?: 1) - 1
        val d = parts.getOrNull(2)?.toIntOrNull() ?: 1
        DatePickerDialog(context, { _, year, month, dayOfMonth ->
            onPicked(String.format(Locale.US, "%04d-%02d-%02d", year, month + 1, dayOfMonth))
        }, y, m, d).show()
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0))
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Filter Reports", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Text("Farmer", fontSize = 12.sp, color = SlateMuted)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(
                            selected = selectedFarmerId == "ALL",
                            onClick = { selectedFarmerId = "ALL" },
                            label = { Text("All Farmers") }
                        )
                        farmers.forEach { f ->
                            FilterChip(
                                selected = selectedFarmerId == f.id,
                                onClick = { selectedFarmerId = f.id },
                                label = { Text(f.name) }
                            )
                        }
                    }

                    if (availableFarms.isNotEmpty()) {
                        Text("Farm", fontSize = 12.sp, color = SlateMuted)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = selectedFarmId == "ALL",
                                onClick = { selectedFarmId = "ALL" },
                                label = { Text("All Farms") }
                            )
                            availableFarms.forEach { fm ->
                                FilterChip(
                                    selected = selectedFarmId == fm.id,
                                    onClick = { selectedFarmId = fm.id },
                                    label = { Text(fm.name) }
                                )
                            }
                        }
                    }

                    Text("Date Filter", fontSize = 12.sp, color = SlateMuted)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(selected = dateMode == "RANGE", onClick = { dateMode = "RANGE" }, label = { Text("Date Range") })
                        FilterChip(selected = dateMode == "SINGLE", onClick = { dateMode = "SINGLE" }, label = { Text("Single Date") })
                        FilterChip(selected = dateMode == "ALL", onClick = { dateMode = "ALL" }, label = { Text("All Time") })
                    }

                    if (dateMode == "RANGE") {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { pickDate(fromDate) { fromDate = it } }, modifier = Modifier.weight(1f)) {
                                Text("From: $fromDate", fontSize = 12.sp)
                            }
                            OutlinedButton(onClick = { pickDate(toDate) { toDate = it } }, modifier = Modifier.weight(1f)) {
                                Text("To: $toDate", fontSize = 12.sp)
                            }
                        }
                    } else if (dateMode == "SINGLE") {
                        OutlinedButton(onClick = { pickDate(singleDate) { singleDate = it } }, modifier = Modifier.fillMaxWidth()) {
                            Text("Selected Date: $singleDate")
                        }
                    }
                }
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MetricMiniCard("Total Charge", BillingFormatter.formatRupees(totalCharge), Modifier.weight(1f))
                MetricMiniCard("Billable Time", BillingFormatter.formatDuration(totalBillableMins), Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MetricMiniCard("Sessions", "${filtered.size}", Modifier.weight(1f))
                MetricMiniCard("Power Cuts", BillingFormatter.formatDuration(totalPausedMins), Modifier.weight(1f))
            }
        }

        if (filtered.isEmpty()) {
            item {
                Text("No motor sessions match the selected filters.", color = SlateMuted, fontSize = 14.sp)
            }
        } else {
            items(filtered, key = { it.id }) { s ->
                SessionCard(
                    session = s,
                    onEdit = { onEditSession(s) },
                    onDelete = { onDeleteSession(s) }
                )
            }
        }
    }
}

@Composable
private fun SettingsTab(
    hourlyRate: Double,
    inviteCode: String,
    isBusy: Boolean,
    onUpdateRate: (Double) -> Unit,
    onJoinWorkspace: (String) -> Unit,
    onSignOut: () -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var rateText by remember(hourlyRate) { mutableStateOf(hourlyRate.toInt().toString()) }
    var joinCode by remember { mutableStateOf("") }
    var copied by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("Billing Rate", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Spacer(Modifier.height(4.dp))
                Text(
                    "Past sessions keep the rate snapshotted when they were saved.",
                    fontSize = 12.sp,
                    color = SlateMuted
                )
                Spacer(Modifier.height(10.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = rateText,
                        onValueChange = { rateText = it },
                        label = { Text("Hourly Rate (₹/hr)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            val parsed = rateText.toDoubleOrNull()
                            if (parsed != null && parsed >= 0) onUpdateRate(parsed)
                        },
                        enabled = rateText.toDoubleOrNull() != null
                    ) {
                        Text("Save")
                    }
                }
            }
        }

        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("Multi-Phone Workspace Sync", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Spacer(Modifier.height(4.dp))
                Text(
                    "Sign in on 2–3 other Android phones with the same Google account, or enter this invite code on another account.",
                    fontSize = 12.sp,
                    color = SlateMuted
                )
                Spacer(Modifier.height(12.dp))
                Surface(
                    color = SurfaceBg,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text("Workspace Invite Code", fontSize = 11.sp, color = SlateMuted)
                            Text(
                                inviteCode.ifBlank { "------" },
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Bold,
                                letterSpacing = 3.sp
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                if (inviteCode.isNotBlank()) {
                                    clipboard.setText(AnnotatedString(inviteCode))
                                    copied = true
                                }
                            }
                        ) {
                            Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (copied) "Copied" else "Copy")
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = joinCode,
                        onValueChange = { joinCode = it.uppercase(Locale.US).take(6) },
                        label = { Text("Join Another Code") },
                        placeholder = { Text("6-char code") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = { onJoinWorkspace(joinCode) },
                        enabled = !isBusy && joinCode.trim().length == 6
                    ) {
                        Text("Join")
                    }
                }
            }
        }

        OutlinedButton(
            onClick = onSignOut,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = Danger),
            border = BorderStroke(1.dp, Danger.copy(alpha = 0.4f))
        ) {
            Icon(Icons.Rounded.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Sign Out", fontWeight = FontWeight.SemiBold)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SessionEditorDialog(
    farmers: List<Farmer>,
    farms: List<Farm>,
    existing: MotorSession?,
    currentRate: Double,
    onDismiss: () -> Unit,
    onSave: (Farmer, Farm, Long, Long, Int, String) -> Unit
) {
    val context = LocalContext.current
    val initialStart = existing?.startTimeMs ?: (System.currentTimeMillis() - 30 * 60000L)
    val initialStop = existing?.stopTimeMs ?: System.currentTimeMillis()

    var selectedFarmerId by remember { mutableStateOf(existing?.farmerId ?: farmers.firstOrNull()?.id ?: "") }
    val farmerFarms = farms.filter { it.farmerId == selectedFarmerId }
    var selectedFarmId by remember(selectedFarmerId) {
        mutableStateOf(
            if (existing?.farmerId == selectedFarmerId && farmerFarms.any { it.id == existing.farmId }) {
                existing.farmId
            } else {
                farmerFarms.firstOrNull()?.id ?: ""
            }
        )
    }

    var startMs by remember { mutableLongStateOf(initialStart) }
    var stopMs by remember { mutableLongStateOf(initialStop) }
    var pausedText by remember { mutableStateOf((existing?.pausedMinutes ?: 0).toString()) }
    var notes by remember { mutableStateOf(existing?.notes ?: "") }

    val rateToUse = existing?.hourlyRateSnapshot ?: currentRate
    val totalMins = ((stopMs - startMs) / 60000.0).roundToInt()
    val pausedMins = max(0, pausedText.toIntOrNull() ?: 0)
    val validTimes = stopMs >= startMs && pausedMins <= totalMins
    val billableMins = max(0, totalMins - pausedMins)
    val previewCharge = BillingFormatter.calculateCharge(billableMins.toDouble(), rateToUse)

    fun pickDate() {
        val cal = Calendar.getInstance().apply { timeInMillis = startMs }
        DatePickerDialog(
            context,
            { _, y, m, d ->
                val startCal = Calendar.getInstance().apply {
                    timeInMillis = startMs
                    set(y, m, d)
                }
                val stopCal = Calendar.getInstance().apply {
                    timeInMillis = stopMs
                    set(y, m, d)
                }
                startMs = startCal.timeInMillis
                stopMs = stopCal.timeInMillis
            },
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH),
            cal.get(Calendar.DAY_OF_MONTH)
        ).show()
    }

    fun pickTime(current: Long, onPicked: (Long) -> Unit) {
        val cal = Calendar.getInstance().apply { timeInMillis = current }
        TimePickerDialog(
            context,
            { _, hour, minute ->
                val next = Calendar.getInstance().apply {
                    timeInMillis = current
                    set(Calendar.HOUR_OF_DAY, hour)
                    set(Calendar.MINUTE, minute)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                onPicked(next.timeInMillis)
            },
            cal.get(Calendar.HOUR_OF_DAY),
            cal.get(Calendar.MINUTE),
            false
        ).show()
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (existing == null) "Log Past Session" else "Edit Session") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Farmer", fontSize = 12.sp, color = SlateMuted)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    farmers.forEach { f ->
                        FilterChip(
                            selected = f.id == selectedFarmerId,
                            onClick = { selectedFarmerId = f.id },
                            label = { Text(f.name) }
                        )
                    }
                }
                Text("Farm", fontSize = 12.sp, color = SlateMuted)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    farmerFarms.forEach { fm ->
                        FilterChip(
                            selected = fm.id == selectedFarmId,
                            onClick = { selectedFarmId = fm.id },
                            label = { Text(fm.name) }
                        )
                    }
                }

                OutlinedButton(onClick = { pickDate() }, modifier = Modifier.fillMaxWidth()) {
                    Text("Date: ${formatDateStr(startMs)}")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { pickTime(startMs) { startMs = it } },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Start: ${format24hStr(startMs)}", fontSize = 12.sp)
                    }
                    OutlinedButton(
                        onClick = { pickTime(stopMs) { stopMs = it } },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Stop: ${format24hStr(stopMs)}", fontSize = 12.sp)
                    }
                }
                OutlinedTextField(
                    value = pausedText,
                    onValueChange = { pausedText = it },
                    label = { Text("Power Cut / Paused Minutes") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Notes (optional)") },
                    singleLine = true
                )

                Surface(
                    color = if (validTimes) EmeraldSoft else DangerSoft,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        if (!validTimes) {
                            Text("Stop time must be after start time and outage <= total time.", color = Danger, fontSize = 12.sp)
                        } else {
                            Text(
                                "Billable: ${BillingFormatter.formatDuration(billableMins)} · Charge: ${BillingFormatter.formatRupees(previewCharge)}",
                                fontWeight = FontWeight.Bold,
                                color = Emerald,
                                fontSize = 13.sp
                            )
                            Text(
                                "Rate applied: ${BillingFormatter.formatRupees(rateToUse)}/hr",
                                fontSize = 11.sp,
                                color = SlateMuted
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val farmer = farmers.find { it.id == selectedFarmerId }
                    val farm = farmerFarms.find { it.id == selectedFarmId }
                    if (farmer != null && farm != null && validTimes) {
                        onSave(farmer, farm, startMs, stopMs, pausedMins, notes)
                    }
                },
                enabled = validTimes && selectedFarmerId.isNotEmpty() && selectedFarmId.isNotEmpty()
            ) { Text("Save") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
