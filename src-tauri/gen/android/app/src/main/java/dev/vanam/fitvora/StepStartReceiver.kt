package dev.vanam.fitvora

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Goes on counting after the phone restarts or the app is updated. */
class StepStartReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) StepService.ensure(context)
  }
}
