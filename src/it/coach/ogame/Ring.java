package it.coach.ogame;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.net.Uri;
import android.os.*;

/** Sveglia: suona sul volume Sveglia, quindi anche con suoneria e notifiche silenziate. Si ferma da sola dopo un minuto. */
public class Ring extends Service {
    static Runnable onStop = () -> {};
    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaPlayer player;

    static void start(Context c, String title, String text) {
        try { c.startForegroundService(new Intent(c, Ring.class).putExtra("title", title).putExtra("text", text)); }
        catch (RuntimeException e) { android.util.Log.e("Coach", "sveglia non avviata", e); } // resta la notifica normale
    }
    static void stop(Context c) { c.stopService(new Intent(c, Ring.class)); }

    @Override public int onStartCommand(Intent in, int flags, int id) {
        if (in == null || "stop".equals(in.getAction())) { stopSelf(); return START_NOT_STICKY; }
        String title = in.getStringExtra("title"), text = in.getStringExtra("text");
        NotificationManager m = getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel("ring", "Sveglia", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null); m.createNotificationChannel(ch); // il suono lo fa il servizio, non la notifica
        int f = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        Intent screen = new Intent(this, RingActivity.class).putExtra("title", title).putExtra("text", text).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent show = PendingIntent.getActivity(this, 1, screen, f), stop = PendingIntent.getService(this, 2, new Intent(this, Ring.class).setAction("stop"), f);
        Notification n = new Notification.Builder(this, "ring").setSmallIcon(R.drawable.icon).setContentTitle(title).setContentText(text).setCategory(Notification.CATEGORY_ALARM)
                .setContentIntent(show).setFullScreenIntent(show, true).setOngoing(true).addAction(new Notification.Action.Builder(null, "Ferma", stop).build()).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(9999, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(9999, n);
        try { startActivity(screen); } catch (RuntimeException e) { /* app non in primo piano: basta la notifica a tutto schermo */ }
        play();
        main.removeCallbacksAndMessages(null); main.postDelayed(this::stopSelf, 60000);
        return START_NOT_STICKY;
    }

    private void play() {
        quiet();
        AudioAttributes a = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        for (int type : new int[]{RingtoneManager.TYPE_ALARM, RingtoneManager.TYPE_RINGTONE, RingtoneManager.TYPE_NOTIFICATION}) {
            Uri u = RingtoneManager.getDefaultUri(type); if (u == null) continue;
            MediaPlayer p = new MediaPlayer();
            try {
                p.setAudioAttributes(a); p.setDataSource(this, u); p.setLooping(true); p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
                p.prepare(); p.start(); player = p; break;
            } catch (java.io.IOException | RuntimeException e) { p.release(); } // suono non leggibile: provo il successivo
        }
        getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(new long[]{0, 600, 400}, 0), a);
    }
    private void quiet() { if (player != null) { player.release(); player = null; } }

    @Override public void onDestroy() { main.removeCallbacksAndMessages(null); quiet(); getSystemService(Vibrator.class).cancel(); onStop.run(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
