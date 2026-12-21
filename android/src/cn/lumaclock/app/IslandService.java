package cn.lumaclock.app;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.session.MediaController;
import android.view.Display;
import android.view.ViewGroup;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.animation.OvershootInterpolator;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.time.ZonedDateTime;
import java.util.List;

/** Small user-controlled window outside LUMA, not an imitation system notification.
 * All state and window operations run on the application main thread. */
public final class IslandService extends Service {
    static final String ENABLED = "outside_clock";
    private static final String CHANNEL = "luma.outside", STOP = "cn.lumaclock.app.STOP_ISLAND";
    private static final int NOTE = 22;
    private static IslandService active;
    private static int visibleClocks;
    private static boolean choosingFile;
    private static long timerPauseUntil;
    private static IslandClock model = new IslandClock(true,true,new long[0],new String[0],false);
    // Only our own playback session, never sessions or notifications from other apps.
    private static MediaController controller;
    private static String track;
    private static boolean playing;
    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("luma_island",MODE_PRIVATE);
    }
    static boolean enabled(Context context) { return prefs(context).getBoolean(ENABLED,false); }
    static boolean running() { return active != null && !active.stopping; }
    static void visibility(boolean started, boolean picker) {
        visibleClocks = Math.max(0,visibleClocks+(started ? 1 : -1));
        if (started) timerPauseUntil = 0;
        choosingFile = picker;
        if (running()) active.refresh();
    }
    // A user-selected grace period, not an inference about a system timer.
    // Returning to LUMA clears it even if the user cancelled in the clock app.
    static void pauseForTimer(int seconds) {
        timerPauseUntil = SystemClock.elapsedRealtime() + seconds*1000L;
        if (running()) active.refresh();
    }
    static void update(IslandClock config) {
        model = config;
        if (running()) active.refresh();
    }
    static void media(MediaController current, String name, boolean isPlaying) {
        controller = current; track = name; playing = isPlaying;
        if (running()) active.refresh();
    }
    static void disable(Context context) {
        timerPauseUntil = 0;
        prefs(context).edit().putBoolean(ENABLED,false).apply();
        if (running()) active.finish();
        else context.stopService(new Intent(context,IslandService.class));
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable tick = this::refresh;
    private final Runnable collapse = () -> expand(false);
    private final IslandClock.Handoff handoff = new IslandClock.Handoff();
    private AudioManager audio;
    private boolean watching;
    private final Runnable settled = () -> { if (watching) refresh(); };
    // Only observe whether the media stream is active. No recording, track
    // identification, notification listener or access to other apps' sessions.
    private final AudioManager.AudioPlaybackCallback audioChanges = new AudioManager.AudioPlaybackCallback() {
        @Override public void onPlaybackConfigChanged(List<AudioPlaybackConfiguration> ignored) {
            if (!watching) return;
            refresh();
            // The mixer may settle just after the player state changes.
            main.removeCallbacks(settled);
            if (watching) main.postDelayed(settled,300);
        }
    };
    private long handoffDelay() {
        if (audio == null) {
            audio = getSystemService(AudioManager.class);
            try { audio.registerAudioPlaybackCallback(audioChanges,main); watching = true; }
            catch (RuntimeException unavailable) { /* Use bounded checks instead. */ }
        }
        boolean activeAudio = false;
        try { activeAudio = audio.isMusicActive(); }
        catch (RuntimeException unavailable) { /* Our own player remains authoritative. */ }
        return handoff.waitMillis(playing,activeAudio,SystemClock.elapsedRealtime());
    }
    private void stopWatching() {
        main.removeCallbacks(settled);
        if (watching) {
            watching = false;
            try { audio.unregisterAudioPlaybackCallback(audioChanges); }
            catch (RuntimeException ignored) { /* Audio service already stopped. */ }
        }
        audio = null;
        handoff.reset();
    }
    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) { stopWatching(); remove(); }
            else refresh();
        }
    };
    private boolean stopping, expanded, registered;
    private Context display;
    private WindowManager windows;
    private LinearLayout card, more;
    private TextView clock, badge, detail, mediaTitle, action;

    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction()) || !enabled(this)) {
            disable(this); stopSelf(startId); return START_NOT_STICKY;
        }
        try {
            startForeground(NOTE,notification());
            active = this;
            stopping = false;
            if (!registered) {
                IntentFilter events = new IntentFilter(Intent.ACTION_SCREEN_OFF);
                events.addAction(Intent.ACTION_SCREEN_ON);
                events.addAction(Intent.ACTION_USER_PRESENT);
                events.addAction(Intent.ACTION_TIME_CHANGED);
                events.addAction(Intent.ACTION_TIMEZONE_CHANGED);
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(screen,events,Context.RECEIVER_NOT_EXPORTED);
                else registerReceiver(screen,events);
                registered = true;
            }
            refresh();
        } catch (RuntimeException unavailable) { fail(); }
        return START_NOT_STICKY;
    }
    private Notification notification() {
        NotificationChannel channel = new NotificationChannel(CHANNEL,"应用外悬浮岛",NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        PendingIntent open = PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this,0,new Intent(this,IslandService.class)
                .setAction(STOP),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_music)
                .setContentTitle("流光时钟 · 应用外悬浮岛").setContentText("仅离开时钟后显示，点击返回时钟")
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setContentIntent(open)
                .addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"关闭悬浮岛",stop).build()).build();
    }
    private void refresh() {
        main.removeCallbacks(tick);
        if (stopping) return;
        if (!IslandClock.visible(enabled(this),visibleClocks>0 || choosingFile,
                getSystemService(PowerManager.class).isInteractive(),getSystemService(KeyguardManager.class).isKeyguardLocked())) {
            stopWatching(); remove(); return;
        }
        try {
            if (!Settings.canDrawOverlays(this)) { disable(this); return; }
            long timerDelay = timerPauseUntil-SystemClock.elapsedRealtime();
            if (timerDelay > 0) {
                stopWatching(); remove();
                main.postDelayed(tick,timerDelay);
                return;
            }
            if (model.automatic) {
                long delay = handoffDelay();
                if (delay > 0) {
                    remove();
                    main.postDelayed(tick,watching ? delay : Math.min(delay,2000));
                    return;
                }
            } else if (audio != null) stopWatching();
            if (card == null) attach();
            IslandClock.Text text = model.format(ZonedDateTime.now());
            if (!TextUtils.equals(clock.getText(),text.clock)) clock.setText(text.clock);
            String tag = controller != null && !model.automatic ? (playing ? "播放中" : "已暂停") : text.badge;
            badge.setVisibility(tag.isEmpty() ? View.GONE : View.VISIBLE);
            if (!TextUtils.equals(badge.getText(),tag)) badge.setText(tag);
            if (!TextUtils.equals(detail.getText(),text.detail)) detail.setText(text.detail);
            mediaTitle.setVisibility(controller == null ? View.GONE : View.VISIBLE);
            mediaTitle.setText(track);
            action.setText(controller == null ? "收起" : playing ? "暂停音乐" : "继续播放");
            long interval = model.seconds ? 1000 : 60000;
            long next = interval-System.currentTimeMillis()%interval+12;
            main.postDelayed(tick,model.automatic && !watching ? Math.min(next,2000) : next);
        } catch (RuntimeException failure) { fail(); }
    }
    private int dp(int value) { return Math.round(value*display.getResources().getDisplayMetrics().density); }
    private TextView label(int size, int color) {
        TextView text = new TextView(display);
        text.setTextColor(color); text.setTextSize(TypedValue.COMPLEX_UNIT_DIP,size);
        text.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        text.setSingleLine(); text.setIncludeFontPadding(false); text.setGravity(Gravity.CENTER);
        text.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        return text;
    }
    private LinearLayout row() {
        LinearLayout row = new LinearLayout(display);
        row.setGravity(Gravity.CENTER); row.setOrientation(LinearLayout.HORIZONTAL);
        return row;
    }
    private void attach() {
        final int type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        if (display == null) {
            if (Build.VERSION.SDK_INT >= 30) {
                Display primary = getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY);
                display = createDisplayContext(primary).createWindowContext(type,null);
            } else display = this;
            windows = display.getSystemService(WindowManager.class);
        }
        // Zero offset at the highest usable edge. Do not cover the system status
        // bar, the camera, or intercept touches outside the actual capsule.
        final int wrap = ViewGroup.LayoutParams.WRAP_CONTENT;
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(wrap,wrap,type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        params.x = params.y = 0;
        if (Build.VERSION.SDK_INT >= 30) params.setFitInsetsTypes(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        params.setTitle("流光时钟 · 应用外悬浮岛");
        card = row(); card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable black = new GradientDrawable();
        black.setColor(Color.BLACK); black.setCornerRadius(dp(21)); black.setStroke(dp(1),0xff35353a);
        card.setBackground(black);
        LinearLayout header = row();
        header.setPadding(dp(8),0,dp(15),0);
        ImageView mark = new ImageView(display); mark.setImageResource(R.drawable.mark);
        header.addView(mark,dp(38),dp(38));
        clock = label(17,Color.WHITE); clock.setFontFeatureSettings("'tnum' 1");
        header.addView(clock);
        badge = label(12,0xff73edff); badge.setPadding(dp(9),0,0,0); badge.setMaxWidth(dp(150)); header.addView(badge);
        header.setOnClickListener(v -> expand(!expanded));
        header.setContentDescription("展开或收起流光时钟");
        card.addView(header,-1,dp(40));
        more = row(); more.setOrientation(LinearLayout.VERTICAL);
        more.setPadding(dp(14),0,dp(14),dp(7));
        detail = label(14,0xffe5e7ef); more.addView(detail,-1,dp(26));
        mediaTitle = label(13,0xffa7adb9); more.addView(mediaTitle,-1,dp(23));
        LinearLayout actions = row();
        action = label(14,0xff73edff);
        action.setOnClickListener(v -> {
            if (controller == null) { expand(false); return; }
            if (playing) controller.getTransportControls().pause(); else controller.getTransportControls().play();
            autoCollapse();
        });
        actions.addView(action,new LinearLayout.LayoutParams(0,dp(44),1));
        TextView close = label(14,0xffd6d7df); close.setText("关闭悬浮岛");
        close.setOnClickListener(v -> disable(this));
        actions.addView(close,new LinearLayout.LayoutParams(0,dp(44),1));
        more.addView(actions,-1,dp(44));
        card.addView(more,Math.min(dp(318),display.getResources().getDisplayMetrics().widthPixels-dp(16)),-2);
        more.setVisibility(View.GONE);
        windows.addView(card,params);
        animateIn();
    }
    private void animateIn() {
        if (!android.animation.ValueAnimator.areAnimatorsEnabled()) return;
        card.animate().cancel(); card.setPivotY(0);
        card.setScaleX(.88f); card.setScaleY(.82f); card.setAlpha(.75f);
        card.animate().scaleX(1).scaleY(1).alpha(1).setDuration(270).setInterpolator(new OvershootInterpolator(.65f)).start();
    }
    private void autoCollapse() {
        main.removeCallbacks(collapse);
        if (expanded) main.postDelayed(collapse,6500);
    }
    private void expand(boolean open) {
        if (card == null) return;
        expanded = open;
        more.setVisibility(open ? View.VISIBLE : View.GONE);
        autoCollapse(); animateIn();
    }
    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        remove(); windows = null; display = null; refresh();
    }
    private void remove() {
        main.removeCallbacks(tick); main.removeCallbacks(collapse);
        if (card == null) return;
        card.animate().cancel();
        try { windows.removeViewImmediate(card); } catch (IllegalArgumentException alreadyGone) { /* permission revoked */ }
        card = more = null; clock = badge = detail = mediaTitle = action = null;
        expanded = false;
    }
    private void fail() {
        Toast.makeText(this,"无法显示顶部悬浮岛，请检查系统悬浮窗和后台运行设置",Toast.LENGTH_LONG).show();
        prefs(this).edit().putBoolean(ENABLED,false).apply();
        finish();
    }
    private void finish() {
        stopping = true; stopWatching(); remove();
        stopForeground(STOP_FOREGROUND_REMOVE); stopSelf();
    }
    @Override public void onDestroy() {
        stopping = true; stopWatching(); remove();
        if (registered) unregisterReceiver(screen);
        if (active == this) active = null;
        super.onDestroy();
    }
}
