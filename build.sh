#!/bin/bash
# Serve l'SDK Android 34: BT = build-tools, JAR = android.jar. Conserva coach.keystore: senza, gli aggiornamenti non si installano sopra.
set -euo pipefail
cd "$(dirname "$0")"
BT=${BT:-/opt/android/build-tools/android-14}; JAR=${JAR:-/opt/android/platform-34-ext7/android-34/android.jar}
node test.js >/dev/null
rm -rf build && mkdir -p build/gen build/cls
$BT/aapt2 compile --dir res -o build/res.zip
$BT/aapt2 link -I "$JAR" --manifest AndroidManifest.xml -A assets --java build/gen -o build/a.apk build/res.zip
javac -parameters -nowarn --release 11 -cp "$JAR" -d build/cls $(find src build/gen -name '*.java')
$BT/d8 --release --min-api 26 --lib "$JAR" --output build $(find build/cls -name '*.class')
(cd build && zip -q a.apk classes.dex)
$BT/zipalign -f 4 build/a.apk build/b.apk
[ -f coach.keystore ] || keytool -genkeypair -keystore coach.keystore -storepass coachogame -alias coach -keyalg RSA -keysize 2048 -validity 10000 -dname CN=Coach
$BT/apksigner sign --ks coach.keystore --ks-pass pass:coachogame --out CoachOGame.apk build/b.apk
$BT/apksigner verify --verbose CoachOGame.apk
