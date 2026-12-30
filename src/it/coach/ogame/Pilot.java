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
    private boolean manual, send, acted, moved, first = true, over; private int tries; private long sharpAt;

    private static PendingIntent pending(Context c) { return PendingIntent.getBroadcast(c, 9996, new Intent(c, Alarms.class).setAction("pilot"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    /** Prossimo giro tra tot minuti; 0 = subito, negativo = spento. */
    static void schedule(Context c, int minutes) {
        if (minutes >= 0) { at(c, System.currentTimeMillis() + (minutes == 0 ? 3000 : Math.min(120, minutes) * MIN), minutes == 0); return; }
        c.getSystemService(AlarmManager.class).cancel(pending(c)); c.getSystemService(NotificationManager.class).cancel(9994);
        Alarms.prefs(c).edit().putBoolean("pilot", false).remove("pilotNext").remove("pilotSharp").apply();
    }
    /** sharp = controllo a orario (ricontrollo prima dell'impatto, attacco in arrivo): usa il canale delle sveglie, che Android non rimanda, e non aspetta che l'app sia libera. */
    static void at(Context c, long at, boolean sharp) {
        AlarmManager m = c.getSystemService(AlarmManager.class);
        Alarms.prefs(c).edit().putBoolean("pilot", true).putLong("pilotNext", at).putBoolean("pilotSharp", sharp).apply();
        boolean exact = Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms();
        if (sharp && exact) m.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open(c)), pending(c));
        else if (exact) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
        if (!running) status(c, at);
    }
    /** Uscendo dall'app si riparte tra un minuto, senza toccare un controllo a orario gia' vicino. */
    static void soon(Context c) {
        SharedPreferences p = Alarms.prefs(c); if (running || (p.getBoolean("pilotSharp", false) && p.getLong("pilotNext", 0) < System.currentTimeMillis() + 3 * MIN)) return;
        schedule(c, 1);
    }
    private static PendingIntent open(Context c) { return PendingIntent.getActivity(c, 9994, new Intent(c, MainActivity.class).putExtra("coach", true), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
    private static NotificationManager channel(Context c) { NotificationManager m = c.getSystemService(NotificationManager.class); m.createNotificationChannel(new NotificationChannel("pilot", "Autopilota", NotificationManager.IMPORTANCE_LOW)); return m; }
    /** Notifica fissa e silenziosa: si vede che l'autopilota e' acceso anche ad app chiusa. */
    private static void status(Context c, long at) {
        channel(c).notify(9994, new Notification.Builder(c, "pilot").setSmallIcon(R.drawable.icon).setContentTitle("Autopilota acceso").setContentText("Prossimo giro alle " + android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(at))).setContentIntent(open(c)).setOngoing(true).setShowWhen(false).build());
    }
    static String state(Context c) {
        PowerManager p = c.getSystemService(PowerManager.class);
        try { return new JSONObject().put("running", running).put("next", Alarms.prefs(c).getLong("pilotNext", 0)).put("battery", p.isIgnoringBatteryOptimizations(c.getPackageName())).toString(); }
        catch (JSONException e) { throw new IllegalStateException(e); }
    }
    /** Acceso e non bloccato fuori dal gioco. */
    static boolean live(SharedPreferences p) { return p.getBoolean("pilot", false) && !p.getBoolean("lost", false); }
    static boolean on(Context c) { return Alarms.prefs(c).getBoolean("pilot", false); }

    /** Il giro automatico aspetta se stai toccando lo schermo nell'app: non deve cambiare le cose mentre giochi. */
    static void run(Context c, boolean manual) {
        if (running) return; // alla fine del giro si programma il prossimo
        if (!manual) {
            if (!on(c)) return;
            boolean sharp = Alarms.prefs(c).getBoolean("pilotSharp", false), wait = MainActivity.busy() && !sharp;
            schedule(c, wait ? 1 : 30); if (wait) return;
            manual = sharp;
        }
        try { c.startForegroundService(new Intent(c, Pilot.class).putExtra("manual", manual)); }
        catch (RuntimeException e) { android.util.Log.e("Coach", "autopilota non avviato", e); } // riprova al giro dopo
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override public int onStartCommand(Intent in, int flags, int id) {
        channel(this);
        Notification n = new Notification.Builder(this, "pilot").setSmallIcon(R.drawable.icon).setContentTitle("Autopilota al lavoro").setContentText("Controllo cosa si può avviare.").setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(9995, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(9995, n);
        if (running) return START_NOT_STICKY;
        running = true; manual = in != null && in.getBooleanExtra("manual", false);
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "coach:pilot"); lock.acquire(5 * MIN);
        host = Alarms.prefs(this).getString("host", "");
        if (host.isEmpty()) { end("Entra una volta nel tuo universo.", 0); return START_NOT_STICKY; }
        core = Core.get(this);
        web = page();
        main.postDelayed(() -> end("Giro interrotto: troppo lento.", 0), 4 * MIN);
        ready();
        return START_NOT_STICKY;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView page() {
        WebView w = new WebView(this); WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(true); s.setJavaScriptCanOpenWindowsAutomatically(true); // la lobby apre l'universo in una finestra nuova
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.layout(0, 0, 1080, 2000);
        w.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onCreateWindow(WebView from, boolean dialog, boolean gesture, Message result) {
                if (over || !entering || lobby != null) return false; // solo la finestra dell'universo, solo mentre si rientra
                lobby = web; web = page(); ((WebView.WebViewTransport) result.obj).setWebView(web); result.sendToTarget(); return true;
            }
        });
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { String k = r.getUrl().getScheme(); return !"https".equals(k) && !(entering && "about".equals(k)); }
            @Override public void onPageFinished(WebView v, String url) { if (over || entering || v != web) return; moved = true; main.removeCallbacksAndMessages("read"); main.postAtTime(Pilot.this::read, "read", SystemClock.uptimeMillis() + 2500); } // gli eventi arrivano poco dopo la pagina
        });
        return w;
    }

    // Di notte il gioco azzera le sessioni. L'accesso alla lobby resta salvato sul telefono: si preme lo stesso pulsante "Ultima partita" che premeresti tu.
    // Il testo va controllato: senza account lo stesso pulsante ne crea uno su un server nuovo.
    // Mai password: se la lobby chiede di accedere si ferma e avvisa. Al massimo ogni due ore, per non scollegarti se stai giocando altrove.
    static final String LOBBY = "lobby.ogame.gameforge.com", ENTER = "(()=>{const b=[...document.querySelectorAll('#joinGame button')].find(x=>!x.closest('a')&&!x.disabled&&/ultima partita|last played/i.test(x.textContent));if(!b)return'no';b.click();return'si'})()";
    private WebView lobby; private boolean entering, knocked; private int knocks;
    static boolean mayEnter(Context c) { return on(c) && System.currentTimeMillis() - Alarms.prefs(c).getLong("entered", 0) > 120 * MIN; }
    private void enter() {
        entering = true; knocked = false; knocks = 0; send = false; acted = false; main.removeCallbacksAndMessages("watch"); main.removeCallbacksAndMessages("read");
        Alarms.prefs(this).edit().putLong("entered", System.currentTimeMillis()).apply();
        web.loadUrl("https://" + LOBBY + "/it_IT/hub"); main.postDelayed(this::knock, 5000);
    }
    private void knock() {
        if (over) return; Uri u = web.getUrl() == null ? Uri.EMPTY : Uri.parse(web.getUrl());
        if (host.equals(u.getHost()) && "/game/index.php".equals(u.getPath())) {
            entering = false; if (lobby != null) { lobby.destroy(); lobby = null; }
            core.js("typeof pilotNote=='function'&&pilotNote('Il gioco ti aveva disconnesso: sono rientrato da solo.')"); CookieManager.getInstance().flush(); open("overview", 0); return;
        }
        if (++knocks > 24) { end("La sessione del gioco è scaduta: riapri OGame dal coach.", 1); return; }
        if (!knocked && LOBBY.equals(u.getHost())) web.evaluateJavascript(ENTER, r -> { if ("\"si\"".equals(r)) knocked = true; });
        main.postDelayed(this::knock, 2500);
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
        if (over || entering) return;
        String at = web.getUrl() == null ? null : Uri.parse(web.getUrl()).getHost();
        if (!host.equals(at) && mayEnter(this)) { enter(); return; }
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
        if (!manual && !acted && MainActivity.busy()) { end("", 2); return; } // hai ripreso in mano il gioco: il giro riparte appena ti fermi
        core.view.evaluateJavascript("JSON.stringify(pilotStep(" + first + "," + (acted && moved) + "))", r -> {
            if (over) return; first = false; acted = false;
            try {
                JSONObject s = new JSONObject((String) new JSONTokener(r).nextValue());
                if (s.has("end")) { Alarms.prefs(this).edit().putLong("pilotDone", System.currentTimeMillis()).apply(); sharpAt = s.optLong("at"); end("", s.getInt("end") > 0 ? s.getInt("end") + 2 : -1); return; }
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
        if (on(this)) { if (sharpAt > 0) at(this, Math.max(sharpAt, System.currentTimeMillis() + 3000), true); else schedule(this, next > 2 ? next - 2 : next == 2 ? 1 : 30); }
        CookieManager.getInstance().flush();
        if (lobby != null) { lobby.stopLoading(); lobby.destroy(); lobby = null; }
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        if (lock != null && lock.isHeld()) lock.release();
        if (MainActivity.visible) MainActivity.refresh.run();
        stopSelf();
    }
    @Override public void onDestroy() { end("Giro interrotto dal telefono.", 0); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
