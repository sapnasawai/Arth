package com.arth

import android.os.Bundle
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "Arth"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
    // The manifest starts this activity with LaunchTheme (jade splash). Switch to the normal theme
    // before any view is created, so the splash background doesn't linger behind the app.
    setTheme(R.style.AppTheme)
    // Required by react-native-screens: Android may try to restore screen fragments after the
    // Activity is recreated (e.g. process death), which crashes without this factory.
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    super.onCreate(savedInstanceState)
    // FLAG_SECURE blocks screenshots and screen recording, and blanks the recent-apps thumbnail,
    // so balances can't leak from there before the JS privacy cover draws. Release builds only:
    // debug builds must allow screenshots for device testing (see docs/SECURITY_BASELINE.md).
    if (!BuildConfig.DEBUG) {
      window.setFlags(
          WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
    }
  }
}
