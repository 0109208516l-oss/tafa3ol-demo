#!/bin/bash
# فحص التطبيق على إموليتور أندرويد 15 قبل التسليم.
# بيصوّر كل شاشة، ويشغّل التجربتين، ويجمع اللي التطبيق كتبه في اللوج.
set +e
mkdir -p shots
exec > >(tee -a shots/run.log) 2>&1
echo "START $(date -u +%Y-%m-%dT%H:%M:%SZ)"

PKG=com.instinct.engagementdemo
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
export PATH="$ANDROID_SDK_ROOT/platform-tools:$ANDROID_SDK_ROOT/emulator:$ANDROID_SDK_ROOT/cmdline-tools/latest/bin:$PATH"

echo "=== apk"
ls -l apk/ || true
cp apk/demo.apk app.apk || { echo "NO APK IN REPO"; exit 1; }
md5sum app.apk | tee shots/apk.txt
BT=$(ls -d $ANDROID_SDK_ROOT/build-tools/* 2>/dev/null | tail -1)
echo "build-tools: $BT"
"$BT/aapt2" dump permissions app.apk > shots/permissions.txt 2>&1
"$BT/aapt2" dump badging app.apk > shots/badging.txt 2>&1
cat shots/permissions.txt
grep -E "package:|sdkVersion|targetSdkVersion|application-label" shots/badging.txt | head -8

echo "=== sdk + avd"
yes | sdkmanager --licenses > shots/licenses.log 2>&1
sdkmanager --install "platform-tools" "emulator" "system-images;android-35;google_apis;x86_64" > shots/sdk.log 2>&1 || { echo SDKFAIL; tail -30 shots/sdk.log; exit 1; }
echo no | avdmanager create avd -n t -k "system-images;android-35;google_apis;x86_64" --force > shots/avd.log 2>&1

echo "=== kvm"
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules > /dev/null
sudo udevadm control --reload-rules >> shots/boot.log 2>&1
sudo udevadm trigger --name-match=kvm >> shots/boot.log 2>&1
sudo chmod 666 /dev/kvm >> shots/boot.log 2>&1
if [ -r /dev/kvm ] && [ -w /dev/kvm ]; then ACCEL="-accel on"; else ACCEL="-accel off"; export ANDROID_I_WANT_MY_TCG=yes; fi
echo "ACCEL=$ACCEL" | tee -a shots/boot.log

echo "=== boot"
nohup "$ANDROID_SDK_ROOT/emulator/emulator" -avd t -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics \
  -skin 1080x2400 -dns-server 8.8.8.8,1.1.1.1 -netdelay none -netspeed full -gpu swiftshader_indirect \
  $ACCEL -camera-back none -camera-front none > shots/emu.log 2>&1 &
adb start-server >> shots/boot.log 2>&1
ok=0
for i in $(seq 1 150); do
  if adb shell getprop sys.boot_completed 2>/dev/null | grep -q 1; then ok=1; echo "BOOTED at $((i*5))s" | tee -a shots/boot.log; break; fi
  sleep 5
done
if [ "$ok" != 1 ]; then echo BOOTFAIL; tail -40 shots/emu.log; exit 1; fi
adb root >> shots/boot.log 2>&1
sleep 6
adb shell wm size | tee -a shots/boot.log
# نفس كثافة شاشته (1080x2400 @ 480dpi = 360x800 css) عشان الصور تبان زي اللي هيشوفه
adb shell wm density 480 | tee -a shots/boot.log
sleep 3
adb shell wm size | tee -a shots/boot.log
adb shell wm density | tee -a shots/boot.log
adb shell settings put global window_animation_scale 0 > /dev/null 2>&1
adb shell settings put global transition_animation_scale 0 > /dev/null 2>&1
adb shell settings put global animator_duration_scale 0 > /dev/null 2>&1

echo "=== install"
adb install -r app.apk 2>&1 | tee shots/install.txt
adb shell pm list packages 2>/dev/null | grep engagementdemo | tee -a shots/install.txt

shot() {
  adb shell screencap -p /sdcard/s.png
  adb pull /sdcard/s.png "shots/$1.png" > /dev/null 2>&1
  echo "shot $1 $(stat -c %s "shots/$1.png" 2>/dev/null)"
}
launch() {
  adb shell am force-stop $PKG
  sleep 1
  adb shell am start -n $PKG/.MainActivity "$@" > /dev/null 2>&1
  sleep "${WAIT:-5}"
}
ui() { adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml "shots/$1" > /dev/null 2>&1; }

echo "=== screens"
WAIT=12 launch
WAIT=5 shot 01-idea
ui ui-01-idea.xml

launch --es screen run
shot 02-run-idle

launch --es screen code
shot 03-code-top
adb shell input swipe 540 1800 540 700 300
sleep 1
adb shell input swipe 540 1800 540 700 300
sleep 1
shot 04-code-scrolled

launch --es screen summary
shot 05-summary

echo "=== greedy run (no limits)"
launch --es screen run --es mode greedy --es action run --es speed 60
shot 06-greedy-mid
sleep 5
shot 07-greedy-end

echo "=== safe run (respects limits)"
launch --es screen run --es mode safe --es action run --es speed 60
sleep 4
shot 08-safe-mid
sleep 10
shot 09-safe-end

echo "=== both (comparison table)"
launch --es screen summary --es action both
sleep 2
shot 10-compare
ui ui-10-compare.xml

echo "=== determinism: greedy again"
launch --es screen run --es mode greedy --es action run --es speed 60
sleep 8
shot 11-greedy-again

echo "=== real taps on the bottom tabs"
launch
ui ui-12-before-tap.xml
cat > /tmp/tap.py <<'PY'
import sys, re
needle = sys.argv[1]
xml = open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()
exact, part = [], []
for m in re.finditer(r'<node[^>]*>', xml):
    s = m.group(0)
    t = re.search(r'text="([^"]*)"', s)
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s)
    if not (t and b):
        continue
    txt = t.group(1)
    x1, y1, x2, y2 = map(int, b.groups())
    c = ((x1 + x2) // 2, (y1 + y2) // 2)
    if txt.strip() == needle:
        exact.append(c)
    elif needle in txt:
        part.append(c)
r = exact or part
if r:
    print(r[0][0], r[0][1])
PY
adb pull /sdcard/ui.xml /tmp/ui.xml > /dev/null 2>&1
echo "tabs found in dump:"; grep -o 'text="[^"]*"' /tmp/ui.xml | head -20
N=0
for TAB in "شغّل التجربة" "الكود" "الخلاصة"; do
  N=$((N+1))
  ui ui-tap.xml
  adb pull /sdcard/ui.xml /tmp/ui.xml > /dev/null 2>&1
  XY=$(python3 /tmp/tap.py "$TAB")
  echo "tap [$TAB] -> $XY"
  if [ -n "$XY" ]; then
    adb shell input tap $XY
    sleep 2
    shot "12-tap-$N"
  fi
done

echo "=== logcat"
adb logcat -d -v brief > shots/logcat-full.txt 2>&1
grep -E "SIM_|SCREEN " shots/logcat-full.txt | sed 's/.*chromium[^:]*: //' > shots/sim-results.txt
cat shots/sim-results.txt
echo "--- end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
