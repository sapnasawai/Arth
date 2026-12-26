package com.arth.capture

import com.arth.BuildConfig

/**
 * Apps whose notifications Arth reads (ADR 0006, decision O13). Must match
 * CAPTURE_SOURCES in src/core/paymentNotification.ts, which checks again.
 * Package names verified on Google Play, 2026-12-25.
 */
internal object CaptureAllowList {
  private val PAYMENT_APPS =
    setOf(
      "com.google.android.apps.nbu.paisa.user", // Google Pay
      "com.phonepe.app", // PhonePe
      "net.one97.paytm", // Paytm
      "in.org.npci.upiapp", // BHIM
    )

  /** `adb shell cmd notification post` posts as this package. Debug builds only. */
  private const val ADB_SHELL = "com.android.shell"

  /** [packageName] must come from StatusBarNotification, never from notification content. */
  fun allows(packageName: String): Boolean =
    packageName in PAYMENT_APPS || (BuildConfig.DEBUG && packageName == ADB_SHELL)
}
