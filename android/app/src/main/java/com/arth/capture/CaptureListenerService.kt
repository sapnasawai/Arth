package com.arth.capture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Reads payment confirmations from allow-listed apps into the encrypted queue
 * (ADR 0006). Runs only after the user grants notification access in system
 * settings, which Arth asks for on a disclosure screen first.
 *
 * Order matters: the package is checked before any notification content is
 * touched, and nothing is ever logged.
 */
class CaptureListenerService : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    try {
      // System-provided package name, not anything from the notification itself.
      if (!CaptureAllowList.allows(sbn.packageName)) {
        return
      }
      val notification = sbn.notification ?: return
      if (carriesOtherPeoplesText(notification) || isStatusNotification(sbn)) {
        return
      }
      val extras = notification.extras ?: return
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
      // The expanded text usually contains the short text and may add words
      // like "failed" or "reversed", so it's preferred when present.
      val text =
        (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))
          ?.toString()
          .orEmpty()
      // Over-long text is dropped, not cut: a cut could remove the very word
      // ("failed", "reversed") that marks it as not a spend.
      if (title.length > MAX_FIELD_CHARS || text.length > MAX_FIELD_CHARS) {
        return
      }
      // Empty (e.g. Android 15 redaction) is queued as-is; the parser drops it.
      CaptureQueue.enqueue(applicationContext, sbn.packageName, title, text, sbn.postTime)
    } catch (_: Throwable) {
      // Never crash the listener, and never log: exceptions could carry content.
    }
  }

  /** Chats and conversations relay text other people wrote (security review N3). */
  private fun carriesOtherPeoplesText(notification: Notification): Boolean {
    if (notification.category == Notification.CATEGORY_MESSAGE) {
      return true
    }
    val extras = notification.extras ?: return false
    val template = extras.getString(Notification.EXTRA_TEMPLATE).orEmpty()
    return template.endsWith("MessagingStyle") || extras.containsKey(Notification.EXTRA_MESSAGES)
  }

  /** Summaries, ongoing and progress notifications are never payment confirmations. */
  private fun isStatusNotification(sbn: StatusBarNotification): Boolean {
    val notification = sbn.notification
    val extras = notification.extras
    return sbn.isOngoing ||
      (notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0 ||
      (extras?.getInt(Notification.EXTRA_PROGRESS_MAX, 0) ?: 0) > 0 ||
      (extras?.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE, false) ?: false)
  }

  private companion object {
    const val MAX_FIELD_CHARS = 500
  }
}
