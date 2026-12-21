package cn.lumaclock.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.SharedPreferences;
import android.os.IBinder;
import android.provider.AlarmClock;
import android.provider.Settings;
import org.json.JSONObject;
import org.json.JSONArray;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.DisplayCutout;
import android.view.RoundedCorner;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.graphics.Insets;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.CheckBox;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.ZonedDateTime;
import java.util.Arrays;

public final class MainActivity extends Activity {
    // The local HTML supplies all resources. The origin enables Web Audio and local storage.
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final int PICK_AUDIO = 10, REQUEST_MIC = 11, REQUEST_PLAYBACK = 12, REQUEST_TRACK = 13;
    private static final int REQUEST_NOTICE = 14;
    private boolean awaitingOverlay;
    private AlertDialog timerPrompt;
    private final SharedPreferences.OnSharedPreferenceChangeListener islandListener = (prefs,key) -> {
        if (IslandService.ENABLED.equals(key)) publishIsland("");
    };
    private MusicService music;
    private Uri pickedAudio;
    private boolean bound, pageReady;
    private int trackSession, trackToken, trackPrompt;
    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            music = ((MusicService.LocalBinder)binder).service();
            observeMusic();
        }
        @Override public void onServiceDisconnected(ComponentName name) {
            music = null;
            if (trackSession != 0) stopPlayback();
            if (trackToken != 0) sendTrack(trackToken,"idle","","",0,0,0);
        }
    };
    private PlaybackMeter playback;
    private boolean foreground, playbackPrompt;
    private int playbackToken, playbackEpoch;
    private WebView clock;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest recordingRequest;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureDisplay();
        awaitingOverlay = savedInstanceState != null && savedInstanceState.getBoolean("askingOverlay");
        IslandService.prefs(this).registerOnSharedPreferenceChangeListener(islandListener);
        playback = new PlaybackMeter(getSystemService(AudioManager.class));
        clock = new WebView(this);
        bound = bindService(new Intent(this,MusicService.class),connection,BIND_AUTO_CREATE);
        clock.setBackgroundColor(Color.rgb(4, 6, 16));
        clock.setOnApplyWindowInsetsListener((view, insets) -> {
            publishInsets(insets);
            return view.onApplyWindowInsets(insets);
        });
        clock.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(clock);
        WebSettings settings = clock.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        clock.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                pageReady = true;
                publishInsets(view.getRootWindowInsets());
                observeMusic();
                publishIsland("");
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // The bridge is only for the bundled document.
            }
        });
        clock.setWebChromeClient(new ClockChromeClient());
        clock.addJavascriptInterface(new Controls(), "LumaAndroid");
        try (InputStream in = getAssets().open("clock.html");
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            for (int n; (n = in.read(buffer)) != -1;) out.write(buffer, 0, n);
            clock.loadDataWithBaseURL(ORIGIN, out.toString(StandardCharsets.UTF_8.name()), "text/html", "UTF-8", null);
        } catch (IOException ex) {
            Toast.makeText(this, "时钟资源读取失败，请重新安装。", Toast.LENGTH_LONG).show();
            finish();
        }
        hideBars();
    }

    private void configureDisplay() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false);
        if (Build.VERSION.SDK_INT >= 29) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        window.setNavigationBarColor(Color.TRANSPARENT);
        window.setStatusBarColor(Color.TRANSPARENT);
    }

    // Old WebViews have no CSS cutout data. Send pixels and let the page convert
    // to CSS units once. Do not add padding to the full-bleed background itself.
    @SuppressWarnings("deprecation")
    private void publishInsets(WindowInsets insets) {
        if (clock == null || insets == null) return;
        int top, right, bottom, left, radius = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets safe = insets.getInsets(WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.mandatorySystemGestures() | WindowInsets.Type.systemBars());
            top = safe.top; right = safe.right; bottom = safe.bottom; left = safe.left;
        } else {
            top = insets.getSystemWindowInsetTop(); right = insets.getSystemWindowInsetRight();
            bottom = insets.getSystemWindowInsetBottom(); left = insets.getSystemWindowInsetLeft();
            if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout cutout = insets.getDisplayCutout();
                if (cutout != null) {
                    top = Math.max(top,cutout.getSafeInsetTop());
                    right = Math.max(right,cutout.getSafeInsetRight());
                    bottom = Math.max(bottom,cutout.getSafeInsetBottom());
                    left = Math.max(left,cutout.getSafeInsetLeft());
                }
            }
            if (Build.VERSION.SDK_INT >= 29) {
                bottom = Math.max(bottom,insets.getMandatorySystemGestureInsets().bottom);
            }
        }
        if (Build.VERSION.SDK_INT >= 31) {
            for (int position : new int[] { RoundedCorner.POSITION_TOP_LEFT, RoundedCorner.POSITION_TOP_RIGHT,
                    RoundedCorner.POSITION_BOTTOM_LEFT, RoundedCorner.POSITION_BOTTOM_RIGHT }) {
                RoundedCorner corner = insets.getRoundedCorner(position);
                if (corner != null) radius = Math.max(radius,corner.getRadius());
            }
        }
        clock.evaluateJavascript("window.onLumaInsets && window.onLumaInsets(" + top + "," + right
                + "," + bottom + "," + left + "," + radius + ")", null);
    }

    public final class Controls {
        @JavascriptInterface public void requestFestivalTimer(int day, String title, boolean trial, int id) {
            runOnUiThread(() -> confirmTimer(FestivalTimer.create(day,title,trial),id));
        }
        @JavascriptInterface public void setOutsideIsland(boolean enabled) {
            runOnUiThread(() -> {
                if (!foreground || awaitingOverlay || isFinishing() || isDestroyed()) return;
                if (!enabled) {
                    IslandService.disable(MainActivity.this);
                    publishIsland("");
                } else if (Settings.canDrawOverlays(MainActivity.this)) armIsland(true);
                else {
                    awaitingOverlay = true;
                    Toast.makeText(MainActivity.this,"请选择「流光时钟」，允许显示在其他应用上层，再返回时钟",Toast.LENGTH_LONG).show();
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));
                    } catch (ActivityNotFoundException | SecurityException unavailable) {
                        try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)); }
                        catch (RuntimeException ignored) { awaitingOverlay = false; publishIsland("error"); }
                    }
                }
            });
        }
        @JavascriptInterface public void updateIsland(boolean hour24, boolean seconds, String dates, boolean automatic) {
            if (dates == null || dates.length() > 8192) return;
            try {
                JSONArray list = new JSONArray(dates);
                int n = Math.min(20,list.length());
                long[] days = new long[n]; String[] names = new String[n];
                for (int i=0;i<n;i++) {
                    JSONArray item = list.getJSONArray(i);
                    days[i] = item.getLong(0);
                    if (days[i] < 0 || days[i] > 2932896) return;
                    names[i] = item.getString(1);
                }
                IslandClock model = new IslandClock(hour24,seconds,days,names,automatic && isXiaomi());
                runOnUiThread(() -> { if (IslandService.enabled(MainActivity.this)) IslandService.update(model); });
            } catch (org.json.JSONException ignored) { /* Keep the last valid schedule. */ }
        }
        @JavascriptInterface public boolean isXiaomi() {
            return "xiaomi".equalsIgnoreCase(Build.MANUFACTURER) || "xiaomi".equalsIgnoreCase(Build.BRAND)
                    || "redmi".equalsIgnoreCase(Build.BRAND) || "redmi".equalsIgnoreCase(Build.MANUFACTURER)
                    || "poco".equalsIgnoreCase(Build.BRAND);
        }
        // Xiaomi documents protocol level 3+ as a device capability, not a
        // guarantee that any particular notification will be promoted.
        @JavascriptInterface public int islandProtocol() {
            try {
                return isXiaomi() ? Settings.System.getInt(getContentResolver(),"notification_focus_protocol",0) : 0;
            } catch (RuntimeException unavailable) { return 0; }
        }
        @JavascriptInterface public void music(String command, int ms, String title, int token) {
            runOnUiThread(() -> musicCommand(command,ms,title,token));
        }

        @JavascriptInterface public void setOrientation(String direction) {
            final int requested;
            switch (direction) {
                case "landscape": requested = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE; break;
                case "portrait": requested = ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT; break;
                case "auto": requested = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED; break;
                default: return;
            }
            runOnUiThread(() -> {
                if (!isFinishing() && !isDestroyed() && getRequestedOrientation() != requested) {
                    setRequestedOrientation(requested);
                }
            });
        }

        // A positive token selects phone playback; 0 stops it. Only a tap on
        // the phone audio switch may cause a runtime permission prompt.
        @JavascriptInterface public void followMusic(int token, boolean ask) {
            runOnUiThread(() -> {
                if (clock == null || isFinishing() || isDestroyed()) return;
                stopPlayback();
                playbackToken = Math.max(0,token);
                if (playbackToken == 0 || playbackPrompt) return;
                if (ask && foreground && recordingRequest == null && !audioAllowed()) {
                    playbackPrompt = true;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},REQUEST_PLAYBACK);
                } else startPlayback();
            });
        }

        @JavascriptInterface public void keepScreenOn(boolean enabled) {
            runOnUiThread(() -> { if (clock != null) clock.setKeepScreenOn(enabled); });
        }
    }

    private void timerResult(int id, String message) {
        if (clock == null || !pageReady || isDestroyed() || isFinishing()) return;
        clock.evaluateJavascript("window.onLumaFestivalTimer && window.onLumaFestivalTimer("+id+","+
                JSONObject.quote(message)+")",null);
    }

    private void confirmTimer(FestivalTimer timer, int id) {
        if (!foreground || !pageReady || clock == null || isFinishing() || isDestroyed()
                || !hasWindowFocus() || timerPrompt != null || id <= 0) {
            timerResult(id,""); return;
        }
        ZonedDateTime now = ZonedDateTime.now();
        if (timer == null) { timerResult(id,"请检查日期和名称，名称最多 12 个字。"); return; }
        if (timer.secondsAt(now) == 0) { timerResult(id,"请重新选择距现在不超过 24 小时的未来日期。"); return; }
        AlertDialog.Builder prompt = new AlertDialog.Builder(this)
                .setTitle("交给系统时钟？")
                .setMessage(timer.description(now)+"\n\n确认后可能立即开始计时，到点可能响铃。请在手机自带的「时钟」里核对或取消。")
                .setNegativeButton("取消",(d,w) -> timerResult(id,""))
                .setOnCancelListener(d -> timerResult(id,""))
                .setOnDismissListener(d -> timerPrompt = null);
        CheckBox pause = new CheckBox(this);
        if (IslandService.enabled(this)) {
            pause.setText("暂时收起悬浮时钟，返回流光时钟或计时到期时恢复");
            pause.setChecked(true);
            int pad = Math.round(18*getResources().getDisplayMetrics().density);
            FrameLayout option = new FrameLayout(this);
            option.setPadding(pad,0,pad,0);
            option.addView(pause);
            prompt.setView(option);
        }
        prompt.setPositiveButton("打开时钟",(d,w) -> {
            if (timerPrompt == null) return;
            timerPrompt = null;
            sendTimer(timer,id,pause.isChecked());
        });
        timerPrompt = prompt.show();
    }

    private void sendTimer(FestivalTimer timer, int id, boolean pause) {
        if (!foreground || isFinishing() || isDestroyed()) { timerResult(id,""); return; }
        int seconds = timer.secondsAt(ZonedDateTime.now());
        if (seconds == 0) { timerResult(id,"计时目标已过或时间发生变化，请重新选择。"); return; }
        Intent request = new Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH,seconds)
                .putExtra(AlarmClock.EXTRA_MESSAGE,timer.title)
                .putExtra(AlarmClock.EXTRA_SKIP_UI,false);
        // This intent has no result confirming creation, let alone promotion by System UI.
        try {
            startActivity(request);
        } catch (ActivityNotFoundException unavailable) {
            timerResult(id,"未找到支持计时的应用，请在手机时钟里手动设置。"); return;
        } catch (SecurityException denied) {
            timerResult(id,"系统未允许打开计时器，请在手机时钟里手动设置。"); return;
        } catch (RuntimeException unavailable) {
            timerResult(id,"无法打开计时器，请在手机时钟里手动设置。"); return;
        }
        if (pause) IslandService.pauseForTimer(seconds);
        timerResult(id,"已请求打开时钟，请在时钟中核对计时。点“完成”可保存这里的节日设置。");
    }

    private void musicCommand(String command, int ms, String title, int token) {
        if (clock == null || isFinishing() || isDestroyed() || token <= 0) return;
        if (!foreground && !"stop".equals(command)) return;
        if ("meter".equals(command)) {
            if (token != trackToken || playbackPrompt || recordingRequest != null || trackPrompt != 0) return;
            if (audioAllowed()) observeMusic();
            else {
                trackPrompt = token;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},REQUEST_TRACK);
            }
            return;
        }
        Intent intent = new Intent(this,MusicService.class).setAction(command)
                .putExtra("position",Math.max(0,ms)).putExtra("token",token);
        try {
            if ("demo".equals(command) || "file".equals(command)) {
                if ("file".equals(command)) {
                    // Never accept a path or URI supplied by JavaScript.
                    if (pickedAudio == null) { sendTrack(token,"error","","",0,0,0); return; }
                    intent.setData(pickedAudio);
                }
                String name = title == null ? "" : title.replace('\n',' ').replace('\r',' ').trim();
                if (name.isEmpty()) name = "本地音乐";
                intent.putExtra("title",name.substring(0,Math.min(name.length(),180)));
                startForegroundService(intent);
            } else if ("stop".equals(command) || "pause".equals(command) || "seek".equals(command)
                    || "play".equals(command)) startService(intent);
        } catch (RuntimeException unavailable) { sendTrack(token,"error","","",0,0,0); }
    }

    private void observeMusic() {
        if (music != null && foreground && pageReady) music.observe(this::sendTrack);
    }

    private void sendTrack(int token, String state, String kind, String title, int ms, int duration, int sessionId) {
        if (clock == null || !foreground || !pageReady) return;
        boolean allowed = audioAllowed();
        int wanted = allowed && playbackToken == 0 ? sessionId : 0;
        if (trackSession != 0 && (trackSession != wanted || token != trackToken)) stopPlayback();
        trackToken = token;
        clock.evaluateJavascript("window.onLumaTrack && window.onLumaTrack(" + token + "," + JSONObject.quote(state)
                + "," + JSONObject.quote(kind) + "," + JSONObject.quote(title) + "," + ms + "," + duration
                + "," + allowed + ")",null);
        // Never attach a local-file meter to session 0 (the global output).
        if (wanted <= 0 || trackSession == wanted) return;
        trackSession = wanted;
        int epoch = ++playbackEpoch;
        playback.start(wanted,(result,bass,mids,highs) -> {
            long when = SystemClock.elapsedRealtime();
            runOnUiThread(() -> {
                if (epoch != playbackEpoch || clock == null || !foreground || SystemClock.elapsedRealtime()-when > 200) return;
                sendTrackBands(token,result,bass,mids,highs);
            });
        });
    }
    private void sendTrackBands(int token, String state, int bass, int mids, int highs) {
        clock.evaluateJavascript("window.onLumaTrackBands && window.onLumaTrackBands(" + token + "," + JSONObject.quote(state)
                + "," + bass + "," + mids + "," + highs + ")",null);
    }

    private boolean audioAllowed() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void stopPlayback() {
        playbackEpoch++;
        trackSession = 0;
        playback.stop();
    }

    private void startPlayback() {
        if (!foreground || playbackToken == 0 || playbackPrompt) return;
        if (!audioAllowed()) {
            sendPlayback("denied",0,0,0);
            return;
        }
        final int epoch = ++playbackEpoch;
        playback.start((state,bass,mids,highs) -> {
            long when = SystemClock.elapsedRealtime();
            runOnUiThread(() -> {
                if (epoch != playbackEpoch || !foreground || clock == null) return;
                if ("playing".equals(state) && SystemClock.elapsedRealtime()-when > 200) return;
                sendPlayback(state,bass,mids,highs);
            });
        });
    }

    private void sendPlayback(String state, int bass, int mids, int highs) {
        // Only internal state names and the three integer levels enter the page.
        clock.evaluateJavascript("window.onLumaPlayback && window.onLumaPlayback(" + playbackToken
                + ",'" + state + "'," + bass + "," + mids + "," + highs + ")",null);
        if ("denied".equals(state) || "unsupported".equals(state)) playbackToken = 0;
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        // Keep the same WebView and audio context across rotations.
        hideBars();
        if (clock != null) clock.requestApplyInsets();
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    private final class ClockChromeClient extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                   FileChooserParams params) {
            if (picker != null) picker.onReceiveValue(null);
            picker = callback;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*");
            try {
                startActivityForResult(intent, PICK_AUDIO);
            } catch (ActivityNotFoundException ex) {
                picker = null;
                callback.onReceiveValue(null);
                Toast.makeText(MainActivity.this, "未找到可用的音频选择器", Toast.LENGTH_SHORT).show();
            }
            return true;
        }

        @Override public void onPermissionRequest(PermissionRequest request) {
            if (!ORIGIN.equals(request.getOrigin().toString()) || recordingRequest != null || playbackPrompt
                    || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                request.deny();
                return;
            }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                recordingRequest = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_MIC);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) {
            if (request == recordingRequest) recordingRequest = null;
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQUEST_TRACK) {
            int requested = trackPrompt;
            trackPrompt = 0;
            if (trackToken == requested && clock != null) {
                if (audioAllowed()) observeMusic();
                else sendTrackBands(requested,"denied",0,0,0);
            }
            return;
        }
        if (code == REQUEST_PLAYBACK) {
            playbackPrompt = false;
            startPlayback();
            return;
        }
        if (code != REQUEST_MIC || recordingRequest == null) return;
        PermissionRequest request = recordingRequest;
        recordingRequest = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else request.deny();
    }

    @Override protected void onActivityResult(int code, int result, Intent intent) {
        super.onActivityResult(code, result, intent);
        if (code != PICK_AUDIO || picker == null) return;
        Uri file = result == RESULT_OK && intent != null ? intent.getData() : null;
        boolean valid = file != null && "content".equals(file.getScheme());
        if (valid) pickedAudio = file;
        picker.onReceiveValue(valid ? new Uri[]{file} : null);
        picker = null;
    }

    private void publishIsland(String reason) {
        if (clock != null && pageReady && foreground) {
            clock.evaluateJavascript("window.onLumaOutside && window.onLumaOutside(" + IslandService.enabled(this)
                    + "," + JSONObject.quote(reason) + ")",null);
        }
    }
    // Start only while the activity is in the foreground. onStop just changes
    // visibility, it never tries to launch a background service.
    private void armIsland(boolean byUser) {
        SharedPreferences prefs = IslandService.prefs(this);
        if (!Settings.canDrawOverlays(this)) {
            IslandService.disable(this);
            publishIsland("denied");
            if (byUser) Toast.makeText(this,"未获得悬浮窗权限，应用外悬浮岛未开启",Toast.LENGTH_SHORT).show();
            return;
        }
        prefs.edit().putBoolean(IslandService.ENABLED,true).apply();
        try {
            if (!IslandService.running()) startForegroundService(new Intent(this,IslandService.class));
        } catch (RuntimeException unavailable) {
            IslandService.disable(this); publishIsland("error"); return;
        }
        publishIsland("");
        if (byUser && Build.VERSION.SDK_INT >= 33 && !prefs.getBoolean("askedNotice",false)
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            prefs.edit().putBoolean("askedNotice",true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},REQUEST_NOTICE);
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("askingOverlay",awaitingOverlay);
        super.onSaveInstanceState(state);
    }
    @Override protected void onStart() {
        super.onStart();
        IslandService.visibility(true,false);
    }
    @Override protected void onResume() {
        super.onResume();
        boolean returning = !foreground;
        foreground = true;
        boolean requested = awaitingOverlay;
        awaitingOverlay = false;
        if (requested || IslandService.enabled(this)) armIsland(requested);
        else publishIsland("");
        if (clock != null) {
            clock.onResume();
            clock.requestApplyInsets();
            clock.evaluateJavascript("window.dispatchEvent(new Event('luma-resume'))",null);
            if (returning) startPlayback();
            observeMusic();
        }
        hideBars();
    }

    @Override protected void onStop() {
        foreground = false;
        if (timerPrompt != null && timerPrompt.isShowing()) timerPrompt.cancel();
        IslandService.visibility(false,picker != null || awaitingOverlay || isChangingConfigurations());
        if (music != null) music.observe(null);
        stopPlayback();
        if (clock != null) {
            clock.evaluateJavascript("window.dispatchEvent(new Event('luma-background'))", null);
            clock.onPause();
        }
        super.onStop();
    }

    @Override public void onBackPressed() {
        clock.evaluateJavascript("window.onLumaBack && window.onLumaBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override protected void onDestroy() {
        foreground = false;
        if (timerPrompt != null) timerPrompt.dismiss();
        if (music != null) music.observe(null);
        IslandService.prefs(this).unregisterOnSharedPreferenceChangeListener(islandListener);
        if (bound) unbindService(connection);
        playback.close();
        if (picker != null) picker.onReceiveValue(null);
        if (recordingRequest != null) recordingRequest.deny();
        clock.removeJavascriptInterface("LumaAndroid");
        clock.destroy();
        clock = null;
        super.onDestroy();
    }
}
