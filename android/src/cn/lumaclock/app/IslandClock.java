package cn.lumaclock.app;

import java.time.Duration;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Clock arithmetic shared by every overlay update. Dates are local epoch days. */
final class IslandClock {
    private final boolean hour24;
    final boolean seconds, automatic;
    private final long[] days;
    private final String[] events;
    private final DateTimeFormatter time;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("M月d日  EEEE", Locale.CHINA);

    IslandClock(boolean hour24, boolean seconds, long[] days, String[] events, boolean automatic) {
        this.hour24 = hour24;
        this.seconds = seconds;
        this.automatic = automatic;
        this.days = days;
        this.events = events;
        time = DateTimeFormatter.ofPattern((hour24 ? "HH" : "hh") + (seconds ? ":mm:ss" : ":mm"),Locale.ROOT);
    }
    static boolean visible(boolean enabled, boolean clockVisible, boolean interactive, boolean locked) {
        return enabled && !clockVisible && interactive && !locked;
    }
    // System UI owns the actual media island; Android only tells us about
    // playback. Bridge short silent gaps between tracks without flashing a clock.
    static final class Handoff {
        private boolean wasPlaying;
        private long resumeAt;

        void reset() { wasPlaying = false; resumeAt = 0; }
        long waitMillis(boolean ourPlayer, boolean deviceAudio, long now) {
            if (ourPlayer || deviceAudio) {
                wasPlaying = true;
                return 15000; // Failsafe recheck if the device misses a callback.
            }
            if (wasPlaying) {
                wasPlaying = false;
                resumeAt = now + 1600;
            }
            return Math.max(0, resumeAt - now);
        }
    }
    static final class Text {
        final String clock, badge, detail;
        Text(String clock, String badge, String detail) {
            this.clock = clock; this.badge = badge; this.detail = detail;
        }
    }
    Text format(ZonedDateTime now) {
        String clock = now.format(time);
        String period = hour24 ? "" : (now.getHour()<12 ? "AM" : "PM");
        long today = now.toLocalDate().toEpochDay();
        String date = now.format(DATE);
        for (int i=0;i<days.length;i++) {
            long left = days[i]-today;
            if (left<0) continue;
            if (left==0) return new Text(clock,events[i]+" · 今天","今天是"+events[i]);
            String badge = left+"天";
            String detail = "距"+events[i]+"  "+badge;
            if (seconds) {
                long remain = Duration.between(now.withNano(0),LocalDate.ofEpochDay(days[i]).atStartOfDay(now.getZone())).getSeconds();
                long whole = remain/86400;
                String hms = String.format(Locale.ROOT,"%02d:%02d:%02d",remain/3600%24,remain/60%60,remain%60);
                badge = whole>0 ? whole+"天" : hms;
                detail = "距"+events[i]+"  "+(whole>0 ? badge+" " : "")+hms;
            }
            return new Text(clock,events[i]+" · "+badge,detail);
        }
        return new Text(clock,period,date);
    }
}
