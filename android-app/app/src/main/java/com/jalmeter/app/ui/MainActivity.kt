package com.jalmeter.app.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.jalmeter.app.model.BillingFormatter
import com.jalmeter.app.model.SyncStatus
import kotlin.math.max
import kotlin.math.roundToInt

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                JalMeterScreen()
            }
        }
    }
}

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
    val error by vm.error.collectAsStateWithLifecycle()

    var selectedTab by remember { mutableIntStateOf(0) }

    if (user == null) {
        Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("JalMeter", fontSize = 28.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                Text("Sign in with Google to sync motor logs across devices.")
            }
        }
        return
    }

    val syncLabel = when (syncStatus) {
        SyncStatus.SYNCED -> "Synced"
        SyncStatus.SYNCING -> "Syncing..."
        SyncStatus.OFFLINE_QUEUED -> "Offline - Changes queued"
        SyncStatus.OFFLINE -> "Offline"
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(workspace?.name ?: "JalMeter", fontWeight = FontWeight.Bold) },
                actions = {
                    Text(syncLabel, fontSize = 12.sp, modifier = Modifier.padding(end = 16.dp))
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(selected = selectedTab == 0, onClick = { selectedTab = 0 }, icon = {}, label = { Text("Motor") })
                NavigationBarItem(selected = selectedTab == 1, onClick = { selectedTab = 1 }, icon = {}, label = { Text("Farmers") })
                NavigationBarItem(selected = selectedTab == 2, onClick = { selectedTab = 2 }, icon = {}, label = { Text("Reports") })
                NavigationBarItem(selected = selectedTab == 3, onClick = { selectedTab = 3 }, icon = {}, label = { Text("Settings") })
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize().padding(16.dp)) {
            if (error != null) {
                Text(error!!, color = Color.Red, modifier = Modifier.padding(bottom = 8.dp))
            }
            when (selectedTab) {
                0 -> {
                    val state = motorState
                    val isActive = state != null && state.status != "idle"
                    if (!isActive) {
                        var selectedFarmerId by remember(farmers) { mutableStateOf(farmers.firstOrNull()?.id ?: "") }
                        val farmerFarms = farms.filter { it.farmerId == selectedFarmerId }
                        var selectedFarmId by remember(farmerFarms) { mutableStateOf(farmerFarms.firstOrNull()?.id ?: "") }

                        Text("Select Farmer & Farm", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = {
                                val f = farmers.find { it.id == selectedFarmerId }
                                val fm = farmerFarms.find { it.id == selectedFarmId }
                                if (f != null && fm != null) vm.startMotor(f, fm)
                            },
                            enabled = selectedFarmerId.isNotEmpty() && selectedFarmId.isNotEmpty(),
                            modifier = Modifier.fillMaxWidth().height(64.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                        ) {
                            Text("START MOTOR", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        val startedAt = state!!.startedAtMs ?: nowMs
                        val activeMs = if (state.status == "paused" && state.pausedAtMs != null) {
                            max(0L, state.pausedAtMs - startedAt - state.accumulatedPausedMs)
                        } else {
                            max(0L, nowMs - startedAt - state.accumulatedPausedMs)
                        }
                        val billableMins = (activeMs / 60000.0).roundToInt()

                        Text("${state.farmerName} · ${state.farmName}", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        Text(BillingFormatter.formatStopwatch(activeMs), fontSize = 44.sp, fontWeight = FontWeight.Bold)
                        Text("Billable: ${BillingFormatter.formatDuration(billableMins)}")
                        Spacer(Modifier.height(16.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Button(
                                onClick = { if (state.status == "running") vm.pauseMotor() else vm.resumeMotor() },
                                modifier = Modifier.weight(1f).height(56.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (state.status == "running") Color(0xFFD97706) else Color(0xFF059669)
                                )
                            ) {
                                Text(if (state.status == "running") "PAUSE (POWER CUT)" else "RESUME")
                            }
                            Button(
                                onClick = { vm.stopMotor() },
                                modifier = Modifier.weight(1f).height(56.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                            ) {
                                Text("STOP & SAVE")
                            }
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(farmers) { farmer ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp)) {
                                    Text(farmer.name, fontWeight = FontWeight.Bold)
                                    Text(farmer.mobile, fontSize = 13.sp)
                                }
                            }
                        }
                    }
                }
                2 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(sessions) { s ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    Modifier.padding(16.dp).fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column {
                                        Text("${s.farmerName} · ${s.farmName}", fontWeight = FontWeight.Bold)
                                        Text("${s.date} · ${BillingFormatter.formatDuration(s.billableMinutes)}")
                                    }
                                    Text(BillingFormatter.formatRupees(s.chargeAmount), fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
                3 -> {
                    val rate = workspace?.hourlyRate ?: 100.0
                    Text("Hourly Rate: ${BillingFormatter.formatRupees(rate)}/hr", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Text("Invite Code: ${workspace?.inviteCode ?: ""}")
                    Spacer(Modifier.height(16.dp))
                    OutlinedButton(onClick = { vm.signOut() }) {
                        Text("Sign Out")
                    }
                }
            }
        }
    }
}
