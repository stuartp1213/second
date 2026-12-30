package com.brokenfield.game;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/** Plays a list of lengths and strengths on the vibration motor. */
class Motor {
    private final Vibrator motor;

    @SuppressWarnings("deprecation")
    Motor(Context c) {
        motor = Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
    }

    boolean present() { return motor != null && motor.hasVibrator(); }

    boolean strength() { return present() && motor.hasAmplitudeControl(); }

    /** ms and strength (0 to 255) are comma separated and as long as each other; nothing at all means stop. */
    @SuppressWarnings("deprecation")
    void play(String ms, String strength) {
        if (!present()) return;
        try {
            if (ms.isEmpty()) { motor.cancel(); return; }
            String[] a = ms.split(","), b = strength.split(",");
            int n = Math.min(Math.min(a.length, b.length), 24);
            long[] t = new long[n];
            int[] s = new int[n];
            boolean graded = motor.hasAmplitudeControl(), any = false;
            for (int i = 0; i < n; i++) {
                t[i] = Math.max(1, Math.min(400, Long.parseLong(a[i])));
                s[i] = Math.max(0, Math.min(255, Integer.parseInt(b[i])));
                if (!graded) s[i] = s[i] < 50 ? 0 : 255; // on or off is all it can do, so leave the faint parts out
                any |= s[i] > 0;
            }
            if (!any) return;
            VibrationEffect e = VibrationEffect.createWaveform(t, s, -1);
            // Marked as part of a game, so the phone treats it as media and not as a notification.
            if (Build.VERSION.SDK_INT >= 33) motor.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA));
            else motor.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build());
        } catch (RuntimeException ignored) { /* a missed buzz is not worth a crash */ }
    }
}
