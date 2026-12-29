package com.brokenfield.game;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Debug;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.PowerManager;
import android.os.Process;
import android.os.SystemClock;
import android.view.Display;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Reads how hard the phone is working, once a second on a thread of its own, for the performance report.
 * Nothing here identifies the owner, and nothing leaves the phone unless they share the report.
 * Android keeps some readings from ordinary apps and phones differ in which, so each is tried and left out if refused.
 */
class Meter {
    private final Context app;
    private final Display display;
    private final PowerManager power;
    private final BatteryManager battery;
    private final ActivityManager memory;
    private final Handler back;
    private final HandlerThread thread;
    private final List<File> clocks = new ArrayList<>(), cpuHeat = new ArrayList<>(), gpuHeat = new ArrayList<>();
    private final JSONArray tops = new JSONArray();
    private final File gpuBusy = new File("/sys/class/kgsl/kgsl-3d0/gpu_busy_percentage"), gpuClock = new File("/sys/class/kgsl/kgsl-3d0/gpuclk");
    private boolean gpuBusyOk, gpuClockOk;
    private volatile String latest = "";
    private boolean going, looked;
    private long tick, lastCpu, lastAt;
    private double headroom = Double.NaN;
    private int pss = -1, graphics = -1, nativeHeap = -1;

    Meter(Context c, Display d) {
        app = c.getApplicationContext();
        display = d;
        power = (PowerManager) app.getSystemService(Context.POWER_SERVICE);
        battery = (BatteryManager) app.getSystemService(Context.BATTERY_SERVICE);
        memory = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
        thread = new HandlerThread("meter", Process.THREAD_PRIORITY_BACKGROUND);
        thread.start();
        back = new Handler(thread.getLooper());
    }

    void run(boolean on) {
        back.post(() -> {
            if (on == going) return;
            going = on;
            lastAt = 0;
            back.removeCallbacksAndMessages(null);
            if (on) step();
        });
    }

    void close() { going = false; thread.quitSafely(); }

    /** The newest readings, as JSON. Never waits for anything. */
    String latest() { return latest; }

    private void step() {
        if (!going) return;
        try { latest = read().toString(); } catch (JSONException | RuntimeException ignored) { /* try again next time */ }
        tick++;
        back.postDelayed(this::step, 1000);
    }

    private JSONObject read() throws JSONException {
        if (!looked) { looked = true; look(); }
        JSONObject o = new JSONObject();
        // processor time this app has used since last time, as a percentage of one core. The game's own script runs in
        // Android's separate web process, which it times itself; this is everything else, drawing included.
        long cpu = Process.getElapsedCpuTime(), now = SystemClock.elapsedRealtime();
        if (lastAt > 0 && now > lastAt) o.put("cpu", Math.round(100.0 * (cpu - lastCpu) / (now - lastAt)));
        lastCpu = cpu;
        lastAt = now;
        Intent b = app.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (b != null) {
            o.put("bat", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0);
            o.put("mv", b.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0));
            o.put("plug", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
            o.put("pct", Math.round(100f * b.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) / Math.max(1, b.getIntExtra(BatteryManager.EXTRA_SCALE, 100))));
        }
        long ua = battery == null ? Long.MIN_VALUE : battery.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
        if (ua != Long.MIN_VALUE && ua != Integer.MIN_VALUE && ua != 0) o.put("ma", Math.round(Math.abs(ua) > 20000 ? ua / 1000.0 : ua)); // meant to be microamps, but some phones give milliamps
        if (Build.VERSION.SDK_INT >= 29) o.put("status", power.getCurrentThermalStatus());
        // Asked too often this answers "not a number", and it moves slowly in any case.
        if (Build.VERSION.SDK_INT >= 30 && tick % 10 == 0) { double h = power.getThermalHeadroom(0); if (!Double.isNaN(h)) headroom = h; }
        if (!Double.isNaN(headroom)) o.put("room", Math.round(headroom * 1000) / 1000.0);
        o.put("save", power.isPowerSaveMode());
        if (display != null) o.put("hz", Math.round(display.getRefreshRate()));
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        memory.getMemoryInfo(m);
        o.put("avail", m.availMem >> 20);
        o.put("low", m.lowMemory);
        if (tick % 10 == 1) {
            Debug.MemoryInfo d = new Debug.MemoryInfo();
            Debug.getMemoryInfo(d);
            pss = kb(d, "summary.total-pss");
            graphics = kb(d, "summary.graphics");
            nativeHeap = kb(d, "summary.native-heap");
        }
        if (pss >= 0) o.put("pss", pss).put("gfx", graphics).put("heap", nativeHeap);
        if (!clocks.isEmpty()) { JSONArray a = new JSONArray(); for (File f : clocks) a.put(number(f) / 1000); o.put("mhz", a); }
        put(o, "cpuC", cpuHeat);
        put(o, "gpuC", gpuHeat);
        if (gpuBusyOk) o.put("gpuBusy", number(gpuBusy));
        if (gpuClockOk) o.put("gpuMhz", number(gpuClock) / 1_000_000);
        return o;
    }

    // What this phone lets us see.
    private void look() {
        for (int i = 0; i < 16; i++) {
            File f = new File("/sys/devices/system/cpu/cpu" + i + "/cpufreq/scaling_cur_freq");
            if (number(f) > 0) { clocks.add(f); tops.put(number(new File(f.getParentFile(), "cpuinfo_max_freq")) / 1000); }
        }
        File[] zones = new File("/sys/class/thermal").listFiles((d, n) -> n.startsWith("thermal_zone"));
        if (zones != null) for (File z : zones) {
            String type = text(new File(z, "type"));
            File t = new File(z, "temp");
            if (type == null || number(t) <= 0) continue;
            type = type.toLowerCase(Locale.ROOT);
            if (type.contains("cpu") && cpuHeat.size() < 12) cpuHeat.add(t); else if (type.contains("gpu") && gpuHeat.size() < 6) gpuHeat.add(t);
        }
        gpuBusyOk = number(gpuBusy) >= 0;
        gpuClockOk = number(gpuClock) > 0;
    }

    private static void put(JSONObject o, String name, List<File> from) throws JSONException {
        double top = -1;
        for (File f : from) { double v = number(f); while (v > 200) v /= 10; top = Math.max(top, v); } // thousandths or tenths of a degree, depending on the phone
        if (top > 0) o.put(name, Math.round(top * 10) / 10.0);
    }

    private static int kb(Debug.MemoryInfo d, String stat) {
        try { return Integer.parseInt(d.getMemoryStat(stat)) >> 10; } catch (RuntimeException e) { return -1; }
    }

    private static String text(File f) {
        try (BufferedReader r = new BufferedReader(new FileReader(f))) { return r.readLine(); } catch (IOException | RuntimeException e) { return null; }
    }

    private static long number(File f) {
        String s = text(f);
        try { return s == null ? -1 : Long.parseLong(s.trim().split("[^0-9-]")[0]); } catch (RuntimeException e) { return -1; }
    }

    /** What sort of phone this is. No serial numbers, accounts or anything else of the owner's. */
    String about(Motor motor) {
        try {
            ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
            memory.getMemoryInfo(m);
            JSONObject o = new JSONObject().put("maker", Build.MANUFACTURER).put("model", Build.MODEL).put("android", Build.VERSION.RELEASE)
                    .put("api", Build.VERSION.SDK_INT).put("board", Build.HARDWARE).put("cores", Runtime.getRuntime().availableProcessors()).put("ramMB", m.totalMem >> 20)
                    .put("motor", motor.present()).put("motorStrength", motor.strength()).put("topMhz", tops);
            if (Build.VERSION.SDK_INT >= 31) o.put("chip", Build.SOC_MANUFACTURER + " " + Build.SOC_MODEL);
            PackageInfo me = app.getPackageManager().getPackageInfo(app.getPackageName(), 0), w = WebView.getCurrentWebViewPackage();
            o.put("app", me.versionName).put("build", Build.VERSION.SDK_INT >= 28 ? me.getLongVersionCode() : (long) me.versionCode);
            if (w != null) o.put("webview", w.versionName);
            if (display != null) { JSONArray a = new JSONArray(); for (Display.Mode d : display.getSupportedModes()) a.put(d.getPhysicalWidth() + "x" + d.getPhysicalHeight() + "@" + Math.round(d.getRefreshRate())); o.put("modes", a); }
            JSONObject can = new JSONObject().put("cpuClock", !clocks.isEmpty()).put("cpuHeat", !cpuHeat.isEmpty()).put("gpuHeat", !gpuHeat.isEmpty()).put("gpuBusy", gpuBusyOk).put("gpuClock", gpuClockOk).put("headroom", !Double.isNaN(headroom));
            return o.put("canRead", can).toString();
        } catch (Exception e) { return "{}"; }
    }
}
