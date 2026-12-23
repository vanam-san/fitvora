package dev.vanam.fitvora

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import androidx.core.content.edit
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class HourRow(val day: String, val hour: Int, val steps: Int, val estimated: Boolean)

/**
 * The step counter's own numbers and settings, apart from `fitvora.db`: the app writes that file
 * with another SQLite library, and two of them on one file can damage it. The app copies changed
 * hours from here (`src-tauri/src/steps.rs`).
 */
class StepStore private constructor(context: Context) : SQLiteOpenHelper(context, "steps.db", null, 1) {
  private val prefs = context.getSharedPreferences("steps", Context.MODE_PRIVATE)

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      "CREATE TABLE hours (day TEXT NOT NULL, hour INTEGER NOT NULL, steps INTEGER NOT NULL, " +
        "estimated INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (day, hour))",
    )
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  var on: Boolean
    get() = prefs.getBoolean("on", false)
    set(value) = prefs.edit { putBoolean("on", value) }

  /** 0 is not paused, [Long.MAX_VALUE] is until the person goes on. */
  var pausedUntil: Long
    get() = prefs.getLong("pausedUntil", 0)
    set(value) = prefs.edit { putLong("pausedUntil", value) }

  /** When counting went on after an interruption nobody has read about; 0 is none. */
  var interruptedAt: Long
    get() = prefs.getLong("interruptedAt", 0)
    set(value) = prefs.edit { putLong("interruptedAt", value) }

  /** 0 is no goal. */
  var goal: Int
    get() = prefs.getInt("goal", 0)
    set(value) = prefs.edit { putInt("goal", value) }

  /** The day the goal was last celebrated. */
  var goalDay: String
    get() = prefs.getString("goalDay", "") ?: ""
    set(value) = prefs.edit { putString("goalDay", value) }

  /** What the person added to or took from the count of `day` by hand. */
  fun correction(day: String): Int = if (prefs.getString("correctionDay", "") == day) prefs.getInt("correction", 0) else 0

  fun setCorrection(day: String, value: Int) = prefs.edit {
    putString("correctionDay", day)
    putInt("correction", value)
  }

  fun lastReading(): StepLedger.Reading? =
    if (prefs.contains("total")) StepLedger.Reading(prefs.getLong("total", 0), prefs.getLong("at", 0), prefs.getInt("boot", 0)) else null

  /** Null forgets it: the next reading only sets the starting point. */
  fun setLastReading(reading: StepLedger.Reading?) = prefs.edit(commit = true) {
    if (reading == null) {
      remove("total")
    } else {
      putLong("total", reading.total)
      putLong("at", reading.atMs)
      putInt("boot", reading.boot)
    }
  }

  @Synchronized
  fun add(counted: Collection<Counted>) {
    if (counted.isEmpty()) return
    val db = writableDatabase
    db.beginTransaction()
    try {
      for (c in counted) {
        val key = arrayOf<Any>(dayOf(c.atMs), hourOf(c.atMs))
        db.execSQL("INSERT OR IGNORE INTO hours (day, hour, steps) VALUES (?, ?, 0)", key)
        db.execSQL(
          "UPDATE hours SET steps = steps + ?, estimated = max(estimated, ?), changed = 1 WHERE day = ? AND hour = ?",
          arrayOf<Any>(c.steps, if (c.estimated) 1 else 0, key[0], key[1]),
        )
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun stepsOn(day: String): Int =
    readableDatabase.rawQuery("SELECT coalesce(sum(steps), 0) FROM hours WHERE day = ?", arrayOf(day)).use {
      it.moveToFirst()
      it.getInt(0)
    }

  fun changed(): List<HourRow> =
    readableDatabase.rawQuery("SELECT day, hour, steps, estimated FROM hours WHERE changed = 1 ORDER BY day, hour", null).use {
      buildList {
        while (it.moveToNext()) add(HourRow(it.getString(0), it.getInt(1), it.getInt(2), it.getInt(3) == 1))
      }
    }

  /** The app has these hours. One that went on meanwhile stays marked as changed. */
  @Synchronized
  fun acknowledge(rows: List<HourRow>) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      val done = ContentValues().apply { put("changed", 0) }
      for (r in rows) db.update("hours", done, "day = ? AND hour = ? AND steps = ?", arrayOf(r.day, "${r.hour}", "${r.steps}"))
      db.delete("hours", "changed = 0 AND day < ?", arrayOf(dayOf(System.currentTimeMillis() - KEEP_MS)))
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  companion object {
    /** Kept a while in case the clock or the time zone goes back. */
    private const val KEEP_MS = 7L * 24 * 60 * 60 * 1000

    @Volatile private var instance: StepStore? = null

    fun get(context: Context): StepStore =
      instance ?: synchronized(this) { instance ?: StepStore(context.applicationContext).also { instance = it } }

    /** The local day as the app writes it, whatever digits the phone's language uses. */
    fun dayOf(ms: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date(ms))

    fun hourOf(ms: Long): Int = Calendar.getInstance().apply { timeInMillis = ms }.get(Calendar.HOUR_OF_DAY)
  }
}
