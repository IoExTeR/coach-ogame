package it.coach.ogame;

import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import org.json.*;

/** Autopilota: apre il gioco in una pagina nascosta, chiede al coach il passo successivo e lo esegue. Fa solo le attività che il giocatore ha messo in automatico. */
public class Pilot extends Service {
    private static final long MIN = 60000;
    static boolean running;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web; private Core core; private String host; private PowerManager.WakeLock lock;
    private boolean manual, send, acted, moved, first = true, over; private int tries;

    private static PendingIntent pending(Context c) { return PendingIntent.getBroadcast(c, 9996, new Intent(c, Alarms.class).setAction("pilot"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    /** Prossimo giro tra tot minuti; negativo = spento. */
    static void schedule(Context c, int minutes) {
        AlarmManager m = c.getSystemService(AlarmManager.class);
        Alarms.prefs(c).edit().putBoolean("pilot", minutes >= 0).apply();
        if (minutes < 0) { m.cancel(pending(c)); return; }
        long at = System.currentTimeMillis() + (minutes == 0 ? 3000 : Math.min(120, minutes) * MIN); // 0 = subito
        if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
    }
    static boolean on(Context c) { return Alarms.prefs(c).getBoolean("pilot", false); }

    /** Il giro automatico aspetta se stai usando l'app: non deve cambiare le cose mentre giochi. */
    static void run(Context c, boolean manual) {
        if (!manual) { if (!on(c)) return; schedule(c, MainActivity.visible ? 5 : 30); if (MainActivity.visible) return; }
        if (running) return;
        try { c.startForegroundService(new Intent(c, Pilot.class).putExtra("manual", manual)); }
        catch (RuntimeException e) { android.util.Log.e("Coach", "autopilota non avviato", e); } // riprova al giro dopo
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override public int onStartCommand(Intent in, int flags, int id) {
        NotificationManager m = getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel("pilot", "Autopilota", NotificationManager.IMPORTANCE_LOW));
        Notification n = new Notification.Builder(this, "pilot").setSmallIcon(R.drawable.icon).setContentTitle("Autopilota al lavoro").setContentText("Controllo cosa si può avviare.").setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(9995, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(9995, n);
        if (running) return START_NOT_STICKY;
        running = true; manual = in != null && in.getBooleanExtra("manual", false);
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "coach:pilot"); lock.acquire(5 * MIN);
        host = Alarms.prefs(this).getString("host", "");
        if (host.isEmpty()) { end("Entra una volta nel tuo universo.", 0); return START_NOT_STICKY; }
        core = Core.get(this);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false); web.getSettings().setAllowContentAccess(false);
        web.layout(0, 0, 1080, 2000);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !"https".equals(r.getUrl().getScheme()); }
            @Override public void onPageFinished(WebView v, String url) { if (over) return; moved = true; main.removeCallbacksAndMessages("read"); main.postAtTime(Pilot.this::read, "read", SystemClock.uptimeMillis() + 2500); } // gli eventi arrivano poco dopo la pagina
        });
        main.postDelayed(() -> end("Giro interrotto: troppo lento.", 0), 4 * MIN);
        ready();
        return START_NOT_STICKY;
    }

    /** Aspetta che la pagina del coach sia pronta, se il processo è appena partito. */
    private void ready() {
        core.view.evaluateJavascript("typeof pilotStep", r -> {
            if (over) return;
            if ("\"function\"".equals(r)) open("overview", 0); else if (++tries > 40) end("Il coach non risponde.", 0); else main.postDelayed(this::ready, 500);
        });
    }

    private void open(String component, long cp) {
        moved = false; web.loadUrl("https://" + host + "/game/index.php?page=ingame&component=" + component + (cp > 0 ? "&cp=" + cp : "")); watch();
    }
    /** Se dopo 20 secondi non è arrivata nessuna pagina, si va avanti: il coach decide se riprovare. */
    private void watch() { main.removeCallbacksAndMessages("watch"); main.postAtTime(() -> { if (!moved) { send = false; step(); } }, "watch", SystemClock.uptimeMillis() + 20000); }

    private void read() {
        if (over) return;
        String at = web.getUrl() == null ? null : Uri.parse(web.getUrl()).getHost();
        if (!host.equals(at)) { end("La sessione del gioco è scaduta: riapri OGame dal coach.", 1); return; }
        if (send) { // la pagina Flotta è pronta: il lettore compila, controlla e invia
            send = false; acted = true; moved = false; web.evaluateJavascript("window.coachSend=true;" + core.reader, r -> watch()); return;
        }
        web.evaluateJavascript("window.coachPilot=true;" + core.reader, r -> {
            if (over) return;
            if ("\"wait\"".equals(r)) { main.removeCallbacksAndMessages("read"); main.postAtTime(this::read, "read", SystemClock.uptimeMillis() + 1000); return; } // contenuto in arrivo; il lettore conta i tentativi
            if (r == null || !r.startsWith("\"")) { watch(); moved = false; return; } // la pagina si sta ricaricando da sola
            core.view.evaluateJavascript("fromGame(" + r + ")", x -> step());
        });
    }

    private void step() {
        if (over) return;
        if (!manual && MainActivity.visible) { end("Fermato: stai usando l'app.", 2); return; }
        core.view.evaluateJavascript("JSON.stringify(pilotStep(" + first + "," + (acted && moved) + "))", r -> {
            if (over) return; first = false; acted = false;
            try {
                JSONObject s = new JSONObject((String) new JSONTokener(r).nextValue());
                if (s.has("end")) { end("", s.getInt("end") > 0 ? s.getInt("end") + 2 : -1); return; }
                if (s.has("go")) {
                    String c = s.getString("go"); if (!c.matches("overview|supplies|facilities|research|shipyard|defenses|messages|galaxy|movement")) throw new JSONException("pagina");
                    open(s.has("g") ? c + "&galaxy=" + s.getInt("g") + "&system=" + s.getInt("s") : c, s.getLong("cp")); return;
                }
                if (s.has("fly")) {
                    String q = s.getString("fly");
                    if (q.length() > 600 || !q.matches("(&(cp|galaxy|system|position|type|mission|am2\\d\\d)=\\d{1,10})+") || !q.matches(".*&mission=(1|3|4|6|7|8|15)(&.*)?")) throw new JSONException("volo");
                    send = true; moved = false; web.loadUrl("https://" + host + "/game/index.php?page=ingame&component=fleetdispatch" + q); watch(); return;
                }
                // il coach passa solo numeri: cosa fare nella pagina lo decide il lettore, che è firmato
                String job = "window.coachDo={t:" + s.getInt("t") + ",n:" + s.getInt("n") + ",l:" + s.getInt("l") + "};";
                acted = true; moved = false;
                web.evaluateJavascript(job + core.reader, x -> { if (over) return; if ("\"via\"".equals(x)) watch(); else { moved = false; step(); } });
            } catch (JSONException | ClassCastException e) { android.util.Log.e("Coach", "autopilota", e); end("Passo non leggibile.", 0); }
        });
    }

    /** next: 0 = riprova tra mezz'ora, 1 = sessione scaduta, 2 = app in uso, altrimenti minuti + 2; -1 = resta com'è. */
    private void end(String why, int next) {
        if (over) return; over = true; running = false; main.removeCallbacksAndMessages(null);
        if (core != null && !why.isEmpty()) core.js("typeof pilotNote=='function'&&pilotNote(" + JSONObject.quote(why) + ")");
        if (next == 1) Guard.lost(this, why); else Guard.found(this);
        if (on(this)) schedule(this, next > 2 ? next - 2 : next == 2 ? 5 : 30);
        CookieManager.getInstance().flush();
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        if (lock != null && lock.isHeld()) lock.release();
        if (MainActivity.visible) MainActivity.refresh.run();
        stopSelf();
    }
    @Override public void onDestroy() { end("Giro interrotto dal telefono.", 0); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
