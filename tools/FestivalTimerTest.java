package cn.lumaclock.app;

import java.time.ZonedDateTime;

public class FestivalTimerTest {
    public static void main(String[] args) {
        ZonedDateTime start = ZonedDateTime.parse("2026-12-31T00:00:00+08:00[Asia/Shanghai]");
        int day = (int)start.toLocalDate().toEpochDay()+1;
        FestivalTimer timer = FestivalTimer.create(day," 元旦 ",false);
        assert timer.title.equals("元旦");
        assert timer.secondsAt(start.minusNanos(1)) == 0;
        assert timer.secondsAt(start) == 86400;
        assert timer.description(start).contains("2027年1月1日 00:00");
        assert timer.description(start).contains("24:00:00");
        assert timer.secondsAt(start.plusHours(12)) == 43200;
        assert timer.secondsAt(start.plusSeconds(86340)) == 60;
        assert timer.secondsAt(start.plusDays(1).minusNanos(1)) == 1;
        // A confirmation that is left open cannot roll over into next year.
        assert timer.secondsAt(start.plusDays(1)) == 0;
        assert timer.secondsAt(start.plusDays(3)) == 0;
        assert timer.secondsAt(start.withZoneSameInstant(java.time.ZoneId.of("America/New_York"))) == 0;

        assert FestivalTimer.create(-1,"元旦",false) == null;
        assert FestivalTimer.create(2932897,"元旦",false) == null;
        for (String invalid : new String[]{null,"  ","1234567890123","a\nb","a\u202eb"}) {
            assert FestivalTimer.create(day,invalid,false) == null;
        }
        FestivalTimer test = FestivalTimer.create(day,"不应发送的名称",true);
        assert !test.title.contains("不应发送");
        assert test.secondsAt(start) == 60 && test.secondsAt(start.plusDays(1)) == 60;
        ZonedDateTime spring = ZonedDateTime.parse("2026-03-08T00:00:00-05:00[America/New_York]");
        FestivalTimer springTimer = FestivalTimer.create((int)spring.toLocalDate().toEpochDay()+1,"生日",false);
        assert springTimer.secondsAt(spring) == 23*3600;
        assert springTimer.secondsAt(spring.minusHours(1)) == 86400;
        ZonedDateTime autumn = ZonedDateTime.parse("2026-11-01T00:00:00-04:00[America/New_York]");
        FestivalTimer autumnTimer = FestivalTimer.create((int)autumn.toLocalDate().toEpochDay()+1,"生日",false);
        assert autumnTimer.secondsAt(autumn) == 0;
        assert autumnTimer.secondsAt(autumn.plusHours(1)) == 86400;
        System.out.println("FestivalTimer: boundaries, labels, trial, delayed confirmation, local midnight, zone changes and DST passed");
    }
}
