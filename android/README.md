# HariPrep Android app (WebView wrapper)
Build: JDK 17, Android SDK 34, Gradle 8.7. Put the release keystore at `hariprep-release.jks` and a `keystore.properties` (storeFile, storePassword, keyAlias, keyPassword) next to this file, then `gradle assembleRelease`.
Push: put Firebase's `google-services.json` in `app/` and set `FCM_SERVICE_ACCOUNT` (service account JSON) on the server. Without them the app still works, with no push.
Always sign updates with the same keystore and raise `versionCode`.
