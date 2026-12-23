package dev.vanam.fitvora

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import kotlin.concurrent.thread

@InvokeArg
class HourArgs {
  lateinit var day: String
  var hour: Int = 0
  var steps: Int = 0
  var estimated: Boolean = false
}

@InvokeArg
class AcknowledgeArgs {
  lateinit var hours: List<HourArgs>
}

@InvokeArg
class ConfigureArgs {
  var goal: Int? = null
  lateinit var day: String
  var correction: Int = 0
}

@InvokeArg
class PauseArgs {
  var paused: Boolean = false
  var untilMs: Long? = null
}

@InvokeArg
class OpenSettingsArgs {
  lateinit var page: String
}

/** The step counter for `src-tauri/src/steps.rs`. */
@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.ACTIVITY_RECOGNITION], alias = "activity")])
class StepPlugin(private val activity: Activity) : Plugin(activity) {
  private val store by lazy { StepStore.get(activity) }

  /** Answer from another thread: these wait for the sensor or the disk. */
  private fun work(invoke: Invoke, action: () -> JSObject?) {
    thread(name = "steps-plugin") {
      try {
        val answer = action()
        if (answer == null) invoke.resolve() else invoke.resolve(answer)
      } catch (e: Exception) {
        invoke.reject(e.message ?: "The step counter failed.")
      }
    }
  }

  @Command
  fun report(invoke: Invoke) = work(invoke) {
    // Android may have stopped the service; the app is open now, so it may start again.
    StepService.ensure(activity)
    StepService.flush()
    val hours = JSArray()
    for (row in store.changed()) {
      hours.put(
        JSObject().apply {
          put("day", row.day)
          put("hour", row.hour)
          put("steps", row.steps)
          put("estimated", row.estimated)
        },
      )
    }
    val until = store.pausedUntil
    val now = System.currentTimeMillis()
    val power = activity.getSystemService(Activity.POWER_SERVICE) as PowerManager
    JSObject().apply {
      put("available", StepService.hasSensor(activity))
      put("on", store.on)
      put("allowed", StepService.isAllowed(activity))
      put("paused", until > now)
      if (until > now && until != Long.MAX_VALUE) put("pausedUntilMs", until)
      if (store.interruptedAt > 0) put("interruptedMs", store.interruptedAt)
      put("batteryUnrestricted", power.isIgnoringBatteryOptimizations(activity.packageName))
      put("hours", hours)
    }
  }

  @Command
  fun acknowledge(invoke: Invoke) {
    val args = invoke.parseArgs(AcknowledgeArgs::class.java)
    work(invoke) {
      store.acknowledge(args.hours.map { HourRow(it.day, it.hour, it.steps, it.estimated) })
      null
    }
  }

  @Command
  fun configure(invoke: Invoke) {
    val args = invoke.parseArgs(ConfigureArgs::class.java)
    work(invoke) {
      val goal = args.goal ?: 0
      if (store.goal != goal || store.correction(args.day) != args.correction) {
        store.goal = goal
        store.setCorrection(args.day, args.correction)
        StepService.refresh()
      }
      null
    }
  }

  @Command
  fun start(invoke: Invoke) {
    if (StepService.isAllowed(activity)) turnOn(invoke) else requestPermissionForAlias("activity", invoke, "permissionAnswered")
  }

  @PermissionCallback
  fun permissionAnswered(invoke: Invoke) {
    if (StepService.isAllowed(activity)) turnOn(invoke) else invoke.resolve(JSObject().apply { put("on", false) })
  }

  private fun turnOn(invoke: Invoke) = work(invoke) {
    if (!store.on) {
      // Steps from before the counter was turned on do not count.
      store.setLastReading(null)
      store.pausedUntil = 0
      store.interruptedAt = 0
      store.on = true
    }
    StepService.ensure(activity)
    JSObject().apply { put("on", true) }
  }

  @Command
  fun stop(invoke: Invoke) = work(invoke) {
    StepService.flush()
    store.on = false
    StepService.stop(activity)
    JSObject().apply { put("on", false) }
  }

  @Command
  fun pause(invoke: Invoke) {
    val args = invoke.parseArgs(PauseArgs::class.java)
    work(invoke) {
      StepService.pause(activity, if (args.paused) args.untilMs ?: Long.MAX_VALUE else 0)
      null
    }
  }

  @Command
  fun dismiss(invoke: Invoke) {
    store.interruptedAt = 0
    invoke.resolve()
  }

  @Command
  fun openSettings(invoke: Invoke) {
    val args = invoke.parseArgs(OpenSettingsArgs::class.java)
    val intent =
      if (args.page == "battery") {
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null))
      }
    activity.startActivity(intent)
    invoke.resolve()
  }
}
