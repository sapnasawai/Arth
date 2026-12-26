package com.arth.capture

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableType
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/** TurboModule behind src/native/NativeNotificationCapture.ts. */
class NotificationCaptureModule(context: ReactApplicationContext) :
  NativeNotificationCaptureSpec(context) {

  // Decryption and file I/O stay off the JS thread.
  private val io = Executors.newSingleThreadExecutor()

  override fun getName(): String = NAME

  override fun isAccessGranted(): Boolean =
    NotificationManagerCompat.getEnabledListenerPackages(reactApplicationContext)
      .contains(reactApplicationContext.packageName)

  override fun openAccessSettings() {
    val context = reactApplicationContext
    // Android 11+ can open Arth's own toggle directly; older versions show the list.
    val detail =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(
            Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
            ComponentName(context, CaptureListenerService::class.java).flattenToString(),
          )
      } else {
        null
      }
    val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
    for (intent in listOfNotNull(detail, list)) {
      // Pin to the system Settings app so another app can't pose as it.
      val system =
        context.packageManager.resolveActivity(intent, PackageManager.MATCH_SYSTEM_ONLY)
          ?: continue // e.g. an OEM build without the detail screen
      try {
        intent.setPackage(system.activityInfo.packageName)
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return
      } catch (_: ActivityNotFoundException) {
        // fall through to the next option
      }
    }
  }

  /** Runs on the I/O thread; rejects (rather than throwing) after the module is torn down. */
  private fun onIo(promise: Promise, task: () -> Unit) {
    try {
      io.execute(task)
    } catch (_: RejectedExecutionException) {
      promise.reject("E_CAPTURE_QUEUE", "Capture is shutting down")
    }
  }

  override fun readQueue(promise: Promise) {
    onIo(promise) {
      try {
        val result = Arguments.createArray()
        CaptureQueue.read(reactApplicationContext).forEach { item ->
          result.pushMap(
            Arguments.createMap().apply {
              putString("id", item.id)
              putString("packageName", item.packageName)
              putString("title", item.title)
              putString("text", item.text)
              putString("postedAt", item.postedAt)
            }
          )
        }
        promise.resolve(result)
      } catch (_: Exception) {
        promise.reject("E_CAPTURE_QUEUE", "Could not read the capture queue") // no detail: may carry content
      }
    }
  }

  override fun acknowledge(ids: ReadableArray, promise: Promise) {
    // Codegen doesn't check element types; anything but a string is skipped.
    val list =
      (0 until ids.size()).mapNotNull { i ->
        if (ids.getType(i) == ReadableType.String) ids.getString(i) else null
      }
    onIo(promise) {
      try {
        CaptureQueue.delete(reactApplicationContext, list)
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("E_CAPTURE_QUEUE", "Could not update the capture queue")
      }
    }
  }

  override fun invalidate() {
    io.shutdown()
    super.invalidate()
  }
}
