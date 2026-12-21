package cn.lumaclock.app;

import java.time.Duration;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** One user-selected local date, never a recurring alarm or a stored schedule. */
final class FestivalTimer {
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("yyyy年M月d日 HH:mm", Locale.CHINA);
    final String title;
    private final LocalDate date; // null only for the fixed one-minute test

    private FestivalTimer(String title, LocalDate date) {
        this.title = title;
        this.date = date;
    }

    static FestivalTimer create(int day, String name, boolean trial) {
        if (trial) return new FestivalTimer("流光时钟 · 1 分钟测试",null);
        if (day < 0 || day > 2932896 || name == null || name.length() > 12) return null;
        String title = name.trim();
        if (!title.matches("[^\\p{Cntrl}\\u2028-\\u202e\\u2066-\\u2069]+")) return null;
        return new FestivalTimer(title,LocalDate.ofEpochDay(day));
    }

    // AlarmClock.EXTRA_LENGTH accepts 1..86400 seconds. Truncating the start
    // rounds the remaining duration UP, including the last fraction of a second.
    int secondsAt(ZonedDateTime now) {
        if (date == null) return 60;
        long remaining = Duration.between(now.withNano(0),date.atStartOfDay(now.getZone())).getSeconds();
        return remaining >= 1 && remaining <= 86400 ? (int)remaining : 0;
    }

    String description(ZonedDateTime now) {
        if (date == null) return "测试时长为 1 分钟，不会更改节日设置。";
        int s = secondsAt(now);
        return title + " · " + date.atStartOfDay(now.getZone()).format(WHEN) +
                String.format(Locale.ROOT,"\n还剩 %02d:%02d:%02d，发送时会重新计算。",s/3600,s/60%60,s%60);
    }
}
