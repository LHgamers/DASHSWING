// Ad settings for DashSwing.
//
// The game ships with built-in house ads (no third-party code). To use real
// ads later:
//   1. Replace the two AdMob IDs below with your own ad unit IDs. The values
//      here are Google's official TEST ids.
//   2. Give the page a small bridge at `globalThis.DashAdNetwork` (for
//      example inside a Cordova / Capacitor / AdMob plugin wrapper):
//         window.DashAdNetwork = {
//           showRewarded: async ({ placement }) => true,   // true = reward earned
//           showInterstitial: async ({ placement }) => {}  // fire and forget
//         }
//      The game calls this bridge first. If it is missing, or the player is
//      offline, the built-in house ad is shown instead.
//   3. Set `network` to 'admob-web' if you load a web ad SDK and implement
//      the same bridge in your page script.
export const AD_CONFIG = {
  // 'house' = built-in ads only. 'admob-web' = use globalThis.DashAdNetwork.
  network: 'admob',
  admob: {
    // Google AdMob TEST ids. REPLACE with your own unit ids for release.
    rewardedId: 'ca-app-pub-2017814965503508/1960996965',
    interstitialId: 'ca-app-pub-2017814965503508/1960996965',
    appId: 'ca-app-pub-2017814965503508~8696282936'
  },
  // One interstitial after this many seconds of active play (default 5 min).
  interstitialEverySeconds: 300,
  // Seconds before the reward / continue button becomes usable.
  adDurationSeconds: 5
}
