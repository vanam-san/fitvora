package dev.vanam.fitvora

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener2
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.text.DateFormat
import java.text.NumberFormat
import java.util.Date
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Counts steps in the background with the phone's own step sensor. The sensor collects readings
 * and delivers them in batches, so the phone can sleep; everything else happens on one thread.
 */
class StepService : Service(), SensorEventListener2 {
  private lateinit var store: StepStore
  private lateinit var ledger: StepLedger
  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private lateinit var sensors: SensorManager
  private val pending = mutableListOf<Counted>()
  private var flushed: CountDownLatch? = null
  private var boot = 0
  private var ready = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    store = StepStore.get(this)
    sensors = getSystemService(SENSOR_SERVICE) as SensorManager
    thread = HandlerThread("steps").apply { start() }
    handler = Handler(thread.looper)
    boot = Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, 0)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!store.on || !canCount(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(), type)
    } catch (e: RuntimeException) {
      // Android may refuse this from the background. The sensor goes on counting, and the steps
      // are caught up when the app opens.
      Log.w(TAG, "could not start counting", e)
      stopSelf()
      return START_NOT_STICKY
    }
    when (intent?.action) {
      ACTION_PAUSE -> pause(this, Long.MAX_VALUE)
      ACTION_RESUME -> pause(this, 0)
    }
    if (!ready) {
      ready = true
      ledger = StepLedger(store.lastReading())
      val sensor = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, BATCH_US, handler)
      running = this
    }
    return START_STICKY
  }

  override fun onDestroy() {
    if (running === this) running = null
    sensors.unregisterListener(this)
    handler.post {
      save()
      thread.quitSafely()
    }
    super.onDestroy()
  }

  override fun onSensorChanged(event: SensorEvent) {
    // Readings of a batch carry their own time, counted from the start of the phone.
    val age = (SystemClock.elapsedRealtimeNanos() - event.timestamp) / 1_000_000
    val at = System.currentTimeMillis() - age.coerceIn(0, MAX_AGE_MS)
    ledger.read(StepLedger.Reading(event.values[0].toLong(), at, boot), paused = at < store.pausedUntil)?.let {
      pending += it
      if (it.estimated) store.interruptedAt = it.atMs
    }
    // A batch arrives as many readings at once: write them together.
    handler.removeCallbacks(saveSoon)
    if (pending.size >= MAX_PENDING) save() else handler.postDelayed(saveSoon, SAVE_DELAY_MS)
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onFlushCompleted(sensor: Sensor?) {
    save()
    flushed?.countDown()
  }

  private val saveSoon = Runnable { save() }

  private fun save() {
    if (!ready) return
    handler.removeCallbacks(saveSoon)
    // In this order a crash in between counts a few steps twice at most, and never loses the day.
    store.add(pending)
    pending.clear()
    ledger.last?.let(store::setLastReading)
    if (running === this) show()
  }

  private fun show() {
    val day = StepStore.dayOf(System.currentTimeMillis())
    val goal = store.goal
    val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    manager.notify(NOTIFICATION_ID, notification())
    val steps = steps(day)
    if (goal > 0 && steps >= goal && store.goalDay != day) {
      store.goalDay = day
      manager.notify(
        GOAL_ID,
        base(GOAL_CHANNEL).setContentTitle("Step goal reached").setContentText("${number(steps)} steps today").setAutoCancel(true).build(),
      )
    }
    val until = store.pausedUntil
    handler.removeCallbacks(refresh)
    if (until != Long.MAX_VALUE && until > System.currentTimeMillis()) handler.postDelayed(refresh, until - System.currentTimeMillis() + 1000)
  }

  private val refresh = Runnable { show() }

  private fun steps(day: String) = (store.stepsOn(day) + store.correction(day)).coerceAtLeast(0)

  private fun number(value: Int) = NumberFormat.getIntegerInstance().format(value)

  private fun base(channel: String): NotificationCompat.Builder {
    val open = packageManager.getLaunchIntentForPackage(packageName)
    return NotificationCompat.Builder(this, channel)
      .setSmallIcon(R.drawable.ic_steps)
      .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
  }

  private fun notification(): Notification {
    createChannels(this)
    val steps = steps(StepStore.dayOf(System.currentTimeMillis()))
    val goal = store.goal
    val until = store.pausedUntil
    val paused = until > System.currentTimeMillis()
    val action = Intent(this, StepService::class.java).setAction(if (paused) ACTION_RESUME else ACTION_PAUSE)
    val tap = PendingIntent.getService(this, if (paused) 2 else 1, action, PendingIntent.FLAG_IMMUTABLE)
    return base(COUNT_CHANNEL)
      .setContentTitle(if (goal > 0) "${number(steps)} of ${number(goal)} steps" else "${number(steps)} steps")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .addAction(0, if (paused) "Resume" else "Pause", tap)
      .apply {
        if (paused) {
          setContentText(
            if (until == Long.MAX_VALUE) "Paused" else "Paused until ${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(until))}",
          )
        } else if (goal > 0) {
          setProgress(goal, steps.coerceAtMost(goal), false)
        }
      }
      .build()
  }

  companion object {
    private const val TAG = "Fitvora steps"
    private const val ACTION_PAUSE = "dev.vanam.fitvora.STEPS_PAUSE"
    private const val ACTION_RESUME = "dev.vanam.fitvora.STEPS_RESUME"
    private const val COUNT_CHANNEL = "steps"
    private const val GOAL_CHANNEL = "steps-goal"
    // The app's own notifications use ids from 1,000,000 and small ones for the rest timer.
    private const val NOTIFICATION_ID = 3_000_001
    private const val GOAL_ID = 3_000_002
    /** The sensor may hold readings back this long while the phone sleeps. */
    private const val BATCH_US = 120_000_000
    private const val MAX_AGE_MS = 24L * 60 * 60 * 1000
    private const val SAVE_DELAY_MS = 2_000L
    private const val MAX_PENDING = 500

    @Volatile private var running: StepService? = null

    fun hasSensor(context: Context): Boolean =
      (context.getSystemService(Context.SENSOR_SERVICE) as SensorManager).getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null

    /** Before Android 10 there is no permission to ask for. */
    fun isAllowed(context: Context): Boolean =
      Build.VERSION.SDK_INT < 29 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED

    fun canCount(context: Context) = hasSensor(context) && isAllowed(context)

    /** Start counting if it is turned on and not running. */
    fun ensure(context: Context) {
      if (running != null || !StepStore.get(context).on || !canCount(context)) return
      try {
        ContextCompat.startForegroundService(context, Intent(context, StepService::class.java))
      } catch (e: RuntimeException) {
        Log.w(TAG, "could not start counting", e)
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, StepService::class.java))
    }

    /** Pause until a time, [Long.MAX_VALUE] for good, or go on with 0. */
    fun pause(context: Context, untilMs: Long) {
      val service = running
      // Steps up to now belong to the time before the change.
      flush()
      StepStore.get(context).pausedUntil = untilMs
      service?.handler?.post { service.show() }
    }

    /** Update the notification after its goal or correction changed. */
    fun refresh() {
      running?.let { it.handler.post { it.show() } }
    }

    /** Have the sensor deliver what it holds back, and write it. Not for the counting thread. */
    fun flush() {
      val service = running ?: return
      val latch = CountDownLatch(1)
      service.flushed = latch
      if (service.sensors.flush(service)) latch.await(500, TimeUnit.MILLISECONDS)
    }

    private fun createChannels(context: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      val manager = context.getSystemService(NOTIFICATION_SERVICE) as NotificationManager
      manager.createNotificationChannel(NotificationChannel(COUNT_CHANNEL, "Step counter", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
      manager.createNotificationChannel(NotificationChannel(GOAL_CHANNEL, "Step goal", NotificationManager.IMPORTANCE_DEFAULT))
    }
  }
}
