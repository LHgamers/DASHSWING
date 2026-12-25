// Native AdMob adapter for DashSwing.
//
// A Play Store build wraps the web page in Capacitor or Cordova. Install the
// AdMob plugin there:
//
//   npm i @capacitor-community/admob
//   npx cap sync android
//
// Then initialise it once and expose the small `DashAdMob` bridge this file
// installs. The web game never imports a native module: it only calls the
// bridge, which is absent in the browser.
//
// AndroidManifest.xml needs the AdMob app id:
//   <meta-data
//     android:name="com.google.android.gms.ads.APPLICATION_ID"
//     android:value="ca-app-pub-2017814965503508~8696282936" />
//
// The interstitial unit below is the one in ads-config.js.
export const ADMOB = {
  appId: 'ca-app-pub-2017814965503508~8696282936',
  interstitialId: 'ca-app-pub-2017814965503508/1960996965'
}

// Call once from the native shell, after the plugin is ready:
//   import { installAdMobBridge } from './ads-native.js'
//   installAdMobBridge({ AdMob, appId: ADMOB.appId })
export function installAdMobBridge({ AdMob, appId = ADMOB.appId } = {}) {
  if (!AdMob) return false
  globalThis.DashAdMob = {
    async showInterstitial({ adUnitId } = {}) {
      try {
        if (AdMob.initialize) await AdMob.initialize({ requestTrackingAuthorization: false, testingDevices: [] })
        if (AdMob.prepareInterstitial) await AdMob.prepareInterstitial({ adId: adUnitId || ADMOB.interstitialId })
        await AdMob.showInterstitial()
        return true
      } catch {
        return false
      }
    }
  }
  globalThis.__DASHSWING_ADMOB_APP_ID__ = appId
  return true
}
