// CI-only real touch injection. This class is never compiled into the APK.
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;
import java.io.BufferedReader;
import java.io.InputStreamReader;

public final class CancelledEdgeGesture {
    private static Object manager;
    private static Method inject;

    private static void event(long down, int action, float x, float y) throws Exception {
        MotionEvent motion = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0);
        motion.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try {
            // WAIT_FOR_RESULT: wait for OS acceptance, not completion of every
            // dispatch. WAIT_FOR_FINISH serialized the move stream into a ~10 s drag.
            if (!Boolean.TRUE.equals(inject.invoke(manager, motion, 1))) {
                throw new IllegalStateException("OS rejected touch event " + action);
            }
        } finally {
            motion.recycle();
        }
    }

    // Real native callback evidence, read-only. The runner must not cancel
    // until the OS has delivered a genuine non-zero predictive progress event.
    // No application event is synthesized by this test harness.
    private static int progressCount() throws Exception {
        Process log = new ProcessBuilder("logcat", "-d", "-s", "AgrinestNavigation:D")
                .redirectErrorStream(true).start();
        int count = 0;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(log.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.contains("Predictive back progressed")) count++;
            }
        }
        if (log.waitFor() != 0) throw new IllegalStateException("Cannot read native progress evidence");
        return count;
    }

    public static void main(String[] args) throws Exception {
        Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
        manager = type.getMethod("getInstance").invoke(null);
        inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
        float start = Float.parseFloat(args[0]);
        float end = Float.parseFloat(args[1]);
        float y = Float.parseFloat(args[2]);
        int baseline = progressCount();
        long down = SystemClock.uptimeMillis();
        float position = start;
        boolean progressed = false;
        event(down, MotionEvent.ACTION_DOWN, start, y);
        try {
            // Cross touch slop promptly, then continue moving after SystemUI
            // has asynchronously established its back-animation target.
            SystemClock.sleep(20);
            for (int i = 1; i <= 8; i++) {
                position = start + (end - start) * (0.32f * i / 8f);
                event(down, MotionEvent.ACTION_MOVE, position, y);
                SystemClock.sleep(18);
            }
            // Keep a continuous, inward gesture alive with the original
            // downTime. Never turn a delayed/missing callback into a pass.
            for (int batch = 0; batch < 6 && !progressed; batch++) {
                for (int i = 1; i <= 8; i++) {
                    float fraction = 0.32f + 0.68f * (batch * 8 + i) / 48f;
                    position = start + (end - start) * fraction;
                    event(down, MotionEvent.ACTION_MOVE, position, y);
                    SystemClock.sleep(45);
                }
                SystemClock.sleep(120);
                progressed = progressCount() > baseline;
            }
        } finally {
            // Always release the pointer, even on a failed native callback.
            event(down, MotionEvent.ACTION_CANCEL, position, y);
        }
        if (!progressed) throw new IllegalStateException("No actual native predictive progress before cancellation");
        System.out.println("NATIVE_TOUCH_CANCEL_INJECTED");
    }
}
