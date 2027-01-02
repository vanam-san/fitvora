package dev.vanam.fitvora

import android.app.Activity
import android.graphics.Color
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class SystemBarsArgs {
  var dark: Boolean = false
}

/** What Android puts behind the navigation buttons before Android 10; the defaults of `enableEdgeToEdge`. */
private val LIGHT_SCRIM = Color.argb(0xe6, 0xff, 0xff, 0xff)
private val DARK_SCRIM = Color.argb(0x80, 0x1b, 0x1b, 0x1b)

/**
 * The app draws behind the status and navigation bars, so the clock and the other icons have to
 * stand out from the theme of the app; called from `src-tauri/src/system_bars.rs`.
 * `enableEdgeToEdge` sets the icons together with the colour behind them, which would otherwise
 * keep following the theme of the phone before Android 10.
 */
@TauriPlugin
class SystemBarsPlugin(private val activity: Activity) : Plugin(activity) {
  @Command
  fun setDark(invoke: Invoke) {
    val dark = invoke.parseArgs(SystemBarsArgs::class.java).dark
    activity.runOnUiThread {
      (activity as ComponentActivity).enableEdgeToEdge(
        statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark },
        navigationBarStyle = SystemBarStyle.auto(LIGHT_SCRIM, DARK_SCRIM) { dark },
      )
      invoke.resolve()
    }
  }
}
