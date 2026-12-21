package cn.lumaclock.app;

import java.time.ZonedDateTime;

public class IslandClockTest {
    public static void main(String[] args) {
        for (int i=0;i<16;i++) {
            boolean on=(i&1)!=0, foreground=(i&2)!=0, screen=(i&4)!=0, lock=(i&8)!=0;
            assert IslandClock.visible(on,foreground,screen,lock)==(i==5);
        }
        IslandClock.Handoff h=new IslandClock.Handoff();
        assert h.waitMillis(false,false,1000)==0;
        assert h.waitMillis(true,false,1200)>0;
        assert h.waitMillis(false,false,2000)==1600;
        assert h.waitMillis(false,false,2500)==1100;
        assert h.waitMillis(false,true,3000)>0; // Next track starts in the gap.
        assert h.waitMillis(true,true,4400)>0;
        assert h.waitMillis(false,true,5000)>0;
        assert h.waitMillis(false,false,6500)==1600;
        assert h.waitMillis(false,false,8099)==1;
        assert h.waitMillis(false,false,8100)==0;
        assert h.waitMillis(false,false,8500)==0;
        assert h.waitMillis(true,false,8600)>0;
        h.reset(); // Disabled, screen locked, or clock brought to front.
        assert h.waitMillis(false,false,8700)==0;
        ZonedDateTime before=ZonedDateTime.parse("2026-12-31T23:59:59+08:00[Asia/Shanghai]");
        long day=before.toLocalDate().toEpochDay();
        IslandClock c=new IslandClock(true,true,new long[]{day+1,day+4},new String[]{"元旦","生日"},true);
        assert c.automatic;
        assert c.format(before).detail.equals("距元旦  00:00:01");
        assert c.format(before).badge.equals("元旦 · 00:00:01");
        assert c.format(before.plusSeconds(1)).clock.equals("00:00:00");
        assert c.format(before.plusSeconds(1)).detail.equals("今天是元旦");
        assert c.format(before.plusSeconds(1)).badge.equals("元旦 · 今天");
        assert c.format(before.plusDays(2)).detail.equals("距生日  1天 00:00:01");
        assert c.format(before.plusDays(2)).badge.equals("生日 · 1天");
        assert c.format(before.plusDays(5)).detail.contains("1月5日");
        IslandClock d=new IslandClock(false,false,new long[]{day+1},new String[]{"元旦"},false);
        assert !d.automatic;
        assert d.format(before).badge.equals("元旦 · 1天");
        assert d.format(before).clock.equals("11:59");
        assert d.format(before.plusSeconds(1)).clock.equals("12:00");
        assert d.format(before.plusDays(2)).badge.equals("PM");
        ZonedDateTime dst=ZonedDateTime.parse("2026-03-08T00:00:00-05:00[America/New_York]");
        c=new IslandClock(true,true,new long[]{dst.toLocalDate().toEpochDay()+1},new String[]{"生日"},true);
        assert c.format(dst).detail.endsWith("23:00:00");
        System.out.println("Visibility, playback handoff, track gaps, reset, midnight, countdown, expiration, 12/24h and DST passed");
    }
}
