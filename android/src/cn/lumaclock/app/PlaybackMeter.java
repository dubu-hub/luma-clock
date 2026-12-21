package cn.lumaclock.app;

import android.media.AudioManager;
import android.media.audiofx.Visualizer;
import android.os.SystemClock;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Foreground only. Never requests audio focus, opens the microphone or saves sound. */
final class PlaybackMeter {
    interface Sink {
        void update(String state, int bass, int mids, int highs);
    }

    private final AudioManager audio;
    // All Visualizer operations, including release, run on the same thread. A
    // quick pause/resume cannot open another effect while the last one closes.
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Future<?> job;

    PlaybackMeter(AudioManager audio) { this.audio = audio; }

    void start(Sink sink) { start(0,sink); }

    void start(int session, Sink sink) {
        stop();
        job = worker.submit(() -> {
            try {
                int failures = 0;
                while (!Thread.currentThread().isInterrupted()) {
                    sink.update("waiting",0,0,0);
                    while (!audio.isMusicActive()) Thread.sleep(400);
                    try {
                        watch(session,sink);
                        failures = 0;
                    } catch (IllegalStateException error) {
                        // A Bluetooth or wired route change can invalidate the effect.
                        if (++failures > 1) throw error;
                        Thread.sleep(350);
                    }
                }
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            } catch (SecurityException denied) {
                sink.update("denied",0,0,0);
            } catch (RuntimeException | LinkageError unsupported) {
                sink.update("unsupported",0,0,0);
            }
        });
    }

    private void watch(int session, Sink sink) throws InterruptedException {
        // Android session 0 is the output mix. Request FFT only, not waveform data.
        Visualizer effect = new Visualizer(session);
        try {
            if (!effect.getEnabled()) {
                int[] range = Visualizer.getCaptureSizeRange();
                check(effect.setCaptureSize(range[1]));
                check(effect.setEnabled(true));
            }
            byte[] fft = new byte[effect.getCaptureSize()];
            MusicBands bands = new MusicBands(fft.length, effect.getSamplingRate());
            int[] levels = new int[3];
            long lastSignal = SystemClock.elapsedRealtime(), nextCheck = lastSignal + 320;
            boolean quiet = false, hadSignal = false;
            while (!Thread.currentThread().isInterrupted()) {
                long now = SystemClock.elapsedRealtime();
                if (now >= nextCheck) {
                    if (!audio.isMusicActive()) return;
                    nextCheck = now + 320;
                }
                check(effect.getFft(fft));
                bands.measure(fft, levels);
                if ((levels[0] | levels[1] | levels[2]) != 0) {
                    quiet = false;
                    hadSignal = true;
                    lastSignal = now;
                    sink.update("playing",levels[0],levels[1],levels[2]);
                } else if (hadSignal) {
                    hadSignal = false;
                    sink.update("playing",0,0,0);
                } else if (!quiet && now-lastSignal >= 3000) {
                    // Some devices report active music but deliver no spectrum.
                    quiet = true;
                    sink.update("quiet",0,0,0);
                }
                Thread.sleep(quiet ? 160 : 32);
            }
        } finally {
            effect.release();
        }
    }

    private static void check(int result) {
        if (result != Visualizer.SUCCESS) throw new IllegalStateException("Visualizer unavailable");
    }

    void stop() {
        if (job != null) job.cancel(true);
        job = null;
    }

    void close() {
        stop();
        worker.shutdownNow();
    }
}
