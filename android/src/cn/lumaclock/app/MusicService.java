package cn.lumaclock.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaMetadataRetriever;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The service owns only real LUMA playback. Other apps' sessions are never accessed. */
public final class MusicService extends Service {
    private static final String CHANNEL = "luma.media";
    private static final int NOTE = 21;
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    private static final AudioAttributes MUSIC = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private final Runnable expire = () -> finishTrack(false);
    private final Runnable tick = this::publish;
    private final Runnable timeout = () -> finishTrack(true);
    private final LocalBinder binder = new LocalBinder();
    private AudioManager audio;
    private AudioFocusRequest focus;
    private boolean focused, resumeOnGain, ready, playing, registered;
    private MediaSession session;
    private MediaPlayer player;
    private Bitmap artwork, defaultCover;
    private String kind = "", title = "", artist;
    private int token, duration, initialPosition;
    private Listener listener;

    interface Listener {
        void changed(int token, String state, String kind, String name, int position, int length, int sessionId);
    }
    final class LocalBinder extends Binder {
        MusicService service() { return MusicService.this; }
    }
    @Override public IBinder onBind(Intent intent) { return binder; }
    void observe(Listener sink) {
        listener = sink;
        publish();
    }
    private void publish() {
        main.removeCallbacks(tick);
        if (listener == null) return;
        String state = player == null ? "idle" : !ready ? "loading" : playing ? "playing" : "paused";
        listener.changed(token,state,kind,title,position(),duration,
                playing && "file".equals(kind) ? player.getAudioSessionId() : 0);
        if (playing) main.postDelayed(tick,450);
    }
    private int position() {
        if (!ready) return 0;
        try { return Math.max(0,player.getCurrentPosition()); }
        catch (IllegalStateException lost) { return 0; }
    }

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) pause(false);
        }
    };
    @Override public void onCreate() {
        super.onCreate();
        audio = getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(MUSIC)
                .setOnAudioFocusChangeListener(change -> {
                    if (change == AudioManager.AUDIOFOCUS_LOSS) pause(false);
                    else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT && playing) pause(true);
                    else if (change == AudioManager.AUDIOFOCUS_GAIN && resumeOnGain) play(false);
                },main).build();
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if ("demo".equals(action) || "file".equals(action)) {
            try { load(intent); }
            catch (RuntimeException failure) { finishTrack(true); }
        } else if (player == null) stopSelf(startId);
        else if (intent.getIntExtra("token",token) == token) {
            if ("play".equals(action)) play(false);
            else if ("pause".equals(action)) pause(false);
            else if ("stop".equals(action)) finishTrack(false);
            else if ("seek".equals(action)) seek(intent.getIntExtra("position",0));
        }
        return START_NOT_STICKY;
    }
    private void load(Intent intent) {
        releaseTrack();
        token = intent.getIntExtra("token",0);
        kind = intent.getAction();
        title = intent.getStringExtra("title");
        artist = "demo".equals(kind) ? "流光时钟" : "本地音乐";
        initialPosition = intent.getIntExtra("position",0);
        if (defaultCover == null) {
            try (InputStream input = getAssets().open("cover.png")) { defaultCover = BitmapFactory.decodeStream(input); }
            catch (IOException ignored) { /* Optional artwork. */ }
        }
        artwork = defaultCover;
        getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL,"音乐播放",NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this,"LUMA Music");
        session.setSessionActivity(openClock());
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { play(false); }
            @Override public void onPause() { pause(false); }
            @Override public void onStop() { finishTrack(false); }
            @Override public void onSeekTo(long value) { seek(value); }
        },main);
        session.setPlaybackToLocal(MUSIC);
        MediaPlayer next = player = new MediaPlayer();
        next.setAudioAttributes(MUSIC);
        next.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
        // Also reset the system seek bar at each repeat, even with the UI asleep.
        next.setOnCompletionListener(p -> {
            if (player != p || !playing) return;
            try { p.start(); playbackState(); publish(); }
            catch (IllegalStateException lost) { finishTrack(true); }
        });
        next.setOnErrorListener((p,what,extra) -> { if (player == p) finishTrack(true); return true; });
        next.setOnSeekCompleteListener(p -> { if (player == p && ready) { playbackState(); publish(); } });
        next.setOnPreparedListener(p -> {
            if (player != p) return;
            main.removeCallbacks(timeout);
            ready = true;
            duration = Math.max(0,p.getDuration());
            metadata();
            if (initialPosition > 0) seek(initialPosition);
            play(true);
        });
        metadata(); playbackState();
        session.setActive(true);
        startForeground(NOTE,notification());
        publish();
        main.postDelayed(timeout,30000);
        final Uri uri = intent.getData();
        // A document provider may block. Do not block the clock or the system
        // session callback thread while opening the selected file.
        files.execute(() -> openFile(next,uri));
    }
    private void openFile(MediaPlayer next, Uri uri) {
        try {
            AssetFileDescriptor file = uri == null ? getAssets().openFd("blue-hour.mp3") :
                    getContentResolver().openAssetFileDescriptor(uri,"r");
            if (file == null) throw new IOException("Missing audio");
            main.post(() -> {
                try (AssetFileDescriptor source = file) {
                    if (player != next) return;
                    next.setDataSource(source);
                    next.prepareAsync();
                } catch (IOException | RuntimeException error) { if (player == next) finishTrack(true); }
            });
            if (uri != null) readArt(next,uri);
        } catch (IOException | RuntimeException error) {
            main.post(() -> { if (player == next) finishTrack(true); });
        }
    }
    private void readArt(MediaPlayer next, Uri uri) {
        MediaMetadataRetriever reader = new MediaMetadataRetriever();
        try {
            reader.setDataSource(this,uri);
            String song = reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            String performer = reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            byte[] bytes = reader.getEmbeddedPicture();
            Bitmap image = null;
            if (bytes != null && bytes.length <= 8*1024*1024) {
                BitmapFactory.Options options = new BitmapFactory.Options();
                options.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
                options.inJustDecodeBounds = false;
                for (options.inSampleSize = 1; Math.max(options.outWidth,options.outHeight)/options.inSampleSize > 384; ) {
                    options.inSampleSize *= 2;
                }
                image = BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
            }
            final Bitmap cover = image;
            main.post(() -> {
                if (player != next) return;
                if (cover != null) artwork = cover;
                title = tag(song,title);
                artist = tag(performer,artist);
                metadata();
                if (ready) getSystemService(NotificationManager.class).notify(NOTE,notification());
                publish();
            });
        } catch (RuntimeException ignored) { /* Fallback: file name and LUMA art. */ }
        finally { try { reader.release(); } catch (Exception ignored) {} }
    }

    private static String tag(String text, String fallback) {
        if (text == null) return fallback;
        String clean = text.replace('\n',' ').replace('\r',' ').trim();
        return clean.isEmpty() ? fallback : clean.substring(0,Math.min(100,clean.length()));
    }

    private void play(boolean justPrepared) {
        if (!ready || playing) return;
        main.removeCallbacks(expire);
        resumeOnGain = false;
        try {
            // Re-enter foreground before requesting focus when resuming from pause.
            if (!justPrepared) startForeground(NOTE,notification());
            if (!focused && audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                finishTrack(true); return;
            }
            focused = true;
            IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy,filter,Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(noisy,filter);
            registered = true;
            player.start(); playing = true;
            playbackState();
            startForeground(NOTE,notification());
            publish();
        } catch (RuntimeException failure) { finishTrack(true); }
    }
    private void pause(boolean transientLoss) {
        if (!ready) return;
        if (playing) {
            try { player.pause(); } catch (IllegalStateException lost) { finishTrack(true); return; }
        }
        playing = false; resumeOnGain = transientLoss;
        dropAudio(!transientLoss);
        playbackState();
        stopForeground(STOP_FOREGROUND_DETACH);
        getSystemService(NotificationManager.class).notify(NOTE,notification());
        main.removeCallbacks(expire);
        main.postDelayed(expire,5*60*1000);
        publish();
    }
    private void seek(long ms) {
        if (!ready || duration == 0) return;
        player.seekTo(Math.min(duration-1,Math.max(0,ms)),MediaPlayer.SEEK_CLOSEST);
    }
    private void metadata() {
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE,title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST,artist)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE,title)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE,artist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION,duration)
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,artwork).build());
        if (ready) IslandService.media(session.getController(),title,playing);
    }
    private void playbackState() {
        long actions = PlaybackState.ACTION_STOP;
        if (ready) actions |= PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SEEK_TO
                | (playing ? PlaybackState.ACTION_PAUSE : PlaybackState.ACTION_PLAY);
        int state = !ready ? PlaybackState.STATE_BUFFERING : playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
                .setState(state,position(),playing ? 1f : 0f).build());
        if (ready) IslandService.media(session.getController(),title,playing);
    }
    private PendingIntent openClock() {
        return PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP),FLAGS);
    }
    private PendingIntent command(String action) {
        return PendingIntent.getService(this,token,new Intent(this,MusicService.class).setAction(action)
                .putExtra("token",token),FLAGS);
    }
    private Notification notification() {
        Notification.Builder note = new Notification.Builder(this,CHANNEL)
                .setSmallIcon(R.drawable.ic_music).setLargeIcon(artwork)
                .setContentTitle(title).setContentText(artist).setContentIntent(openClock())
                .setOnlyAlertOnce(true).setShowWhen(false).setOngoing(playing || !ready)
                .setCategory(Notification.CATEGORY_TRANSPORT).setDeleteIntent(command("stop"));
        if (Build.VERSION.SDK_INT >= 31) note.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if (ready) note.addAction(new Notification.Action.Builder(playing ? android.R.drawable.ic_media_pause :
                android.R.drawable.ic_media_play,playing ? "暂停" : "播放",command(playing ? "pause":"play")).build());
        note.addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"停止",command("stop")).build());
        return note.setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken())
                .setShowActionsInCompactView(0)).build();
    }
    private void dropAudio(boolean abandon) {
        if (registered) { unregisterReceiver(noisy); registered = false; }
        if (abandon && focused) { focused = false; audio.abandonAudioFocusRequest(focus); }
    }
    private void releaseTrack() {
        main.removeCallbacks(tick); main.removeCallbacks(expire); main.removeCallbacks(timeout);
        dropAudio(true);
        ready = playing = resumeOnGain = false;
        duration = 0;
        if (player != null) { player.release(); player = null; }
        if (session != null) {
            IslandService.media(null,null,false);
            session.setActive(false); session.release(); session = null;
        }
        artwork = null;
    }
    private void finishTrack(boolean error) {
        releaseTrack();
        stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).cancel(NOTE);
        if (listener != null) listener.changed(token,error ? "error":"idle",kind,title,0,0,0);
        stopSelf();
    }
    @Override public void onDestroy() {
        listener = null;
        releaseTrack();
        files.shutdownNow();
        getSystemService(NotificationManager.class).cancel(NOTE);
        super.onDestroy();
    }
}
