package cn.lumaclock.app;

/** Convert Visualizer's packed, signed FFT into three levels in [0, 1000]. */
final class MusicBands {
    private final int low, mid, high, end;

    MusicBands(int size, int milliHz) {
        if (size < 8 || milliHz <= 0) throw new IllegalArgumentException("Invalid playback format");
        double width = milliHz / (1000.0 * size);
        // Bin 0 contains DC and Nyquist, not a real/imaginary frequency pair.
        low = Math.max(1, (int)Math.ceil(30 / width));
        mid = Math.max(low + 1, (int)Math.ceil(180 / width));
        high = Math.max(mid + 1, (int)Math.ceil(1500 / width));
        end = Math.min(size / 2, (int)Math.ceil(8400 / width));
    }

    void measure(byte[] fft, int[] levels) {
        levels[0] = level(fft, low, Math.min(mid, end));
        levels[1] = level(fft, mid, Math.min(high, end));
        levels[2] = level(fft, high, end);
    }

    private static int level(byte[] fft, int from, int to) {
        if (from >= to) return 0;
        double power = 0;
        for (int k = from; k < to; k++) {
            int real = fft[2*k], imaginary = fft[2*k+1];
            power += real*real + imaginary*imaginary;
        }
        // Compress the dynamic range without turning digital silence into a beat.
        return (int)Math.min(1000, 1000 * Math.log1p(Math.sqrt(power / (to-from))) / Math.log(65));
    }
}
