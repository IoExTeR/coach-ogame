#!/bin/bash
# Serve l'SDK Android 34: BT = build-tools, JAR = android.jar. Conserva coach.keystore: senza, gli aggiornamenti non si installano sopra.
set -euo pipefail
cd "$(dirname "$0")"
BT=${BT:-/opt/android/build-tools/android-14}; JAR=${JAR:-/opt/android/platform-34-ext7/android-34/android.jar}
node test.js >/dev/null
# LITE=1 crea l'APK senza accessibilità e lettura notifiche, che Play Protect blocca più spesso
OUT=CoachOGame${LITE:+-leggera}.apk
rm -rf build && mkdir -p build/gen build/cls
$BT/aapt2 compile --dir res -o build/res.zip
python3 - "${LITE:-}" <<'PY'
import re, sys
s = open('AndroidManifest.xml').read()
open('build/AndroidManifest.xml', 'w').write(re.sub(r'(?s)\s*<service.*?</service>', '', s) if sys.argv[1] else s)
PY
$BT/aapt2 link -I "$JAR" --manifest build/AndroidManifest.xml -A assets --java build/gen -o build/a.apk build/res.zip
javac -parameters -nowarn --release 11 -cp "$JAR" -d build/cls $(find src build/gen -name '*.java')
$BT/d8 --release --min-api 26 --lib "$JAR" --output build $(find build/cls -name '*.class')
(cd build && zip -q a.apk classes.dex)
$BT/zipalign -f 4 build/a.apk build/b.apk
[ -f coach.keystore ] || keytool -genkeypair -keystore coach.keystore -storepass coachogame -alias coach -keyalg RSA -keysize 2048 -validity 10000 -dname CN=Coach
$BT/apksigner sign --ks coach.keystore --ks-pass pass:coachogame --out $OUT build/b.apk
$BT/apksigner verify --verbose $OUT
