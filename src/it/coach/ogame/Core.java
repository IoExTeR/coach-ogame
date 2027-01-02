package it.coach.ogame;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.os.*;
import android.provider.Settings;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

/** Il cervello del coach: una sola pagina, condivisa tra l'app e il riquadro sopra gli altri programmi. */
@SuppressLint("StaticFieldLeak") // l'Activity viene staccata in detach()
class Core {
    private static Core one;
    final WebView view;
    final Set<Runnable> onBar = new HashSet<>();
    String title = "Coach OGame", sub = "", reader = "";
    Runnable onGame = () -> {};
    java.util.function.Consumer<String> onGo = q -> {};
    Runnable onForum = () -> {};
    private final MutableContextWrapper wrap;
    private final Context app;
    static final String FORUM = "board.it.ogame.gameforge.com";
    private final Handler main = new Handler(Looper.getMainLooper());
    private final String agent;

    static Core get(Context c) { if (one == null) one = new Core(c.getApplicationContext()); return one; }

    @SuppressLint("SetJavaScriptEnabled")
    private Core(Context app) {
        this.app = app;
        wrap = new MutableContextWrapper(app);
        view = new WebView(wrap);
        view.setBackgroundColor(0xFF0D1520);
        view.getSettings().setJavaScriptEnabled(true); agent = view.getSettings().getUserAgentString();
        view.getSettings().setAllowFileAccess(true); // la versione aggiornata sta nella memoria privata dell'app
        view.addJavascriptInterface(new Bridge(), "Coach"); // solo qui: le pagine di OGame non vedono mai questo ponte
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
        });
        load();
    }

    void load() {
        File dir = Updater.current(app);
        try (InputStream in = dir == null ? app.getAssets().open("read.js") : new FileInputStream(new File(dir, "read.js")); Scanner s = new Scanner(in, "UTF-8")) { reader = s.useDelimiter("\\A").next(); }
        catch (IOException e) { throw new UncheckedIOException(e); }
        view.loadUrl(dir == null ? "file:///android_asset/index.html" : "file://" + dir.getAbsolutePath() + "/index.html");
    }

    void attach(Activity a) { wrap.setBaseContext(a); }
    void detach(Activity a) { if (wrap.getBaseContext() == a) { wrap.setBaseContext(app); onGame = () -> {}; onGo = q -> {}; onForum = () -> {}; } }
    // ---- Voce del TG: quella del telefono, in italiano ----
    private android.speech.tts.TextToSpeech tts;
    private android.speech.tts.Voice usual;
    private boolean voice;
    private String motor = "";
    private Runnable waiting, failed;
    private void told(String id, String how) { view.post(() -> js("tgVoice(" + id + ",'" + how + "')")); }
    /** Prepara il motore vocale richiesto (vuoto: quello del telefono), poi fa ok; se l'italiano manca fa no. */
    private void ready(String engine, Runnable ok, Runnable no) {
        if (tts != null && !engine.equals(motor)) { tts.shutdown(); tts = null; voice = false; }
        if (tts != null && voice) { ok.run(); return; }
        waiting = ok; failed = no;
        if (tts != null) return;
        motor = engine;
        android.speech.tts.TextToSpeech[] mine = new android.speech.tts.TextToSpeech[1];
        mine[0] = tts = new android.speech.tts.TextToSpeech(app, s -> view.post(() -> {
            if (tts != mine[0]) return; // nel frattempo ne e' stato scelto un altro
            voice = s == android.speech.tts.TextToSpeech.SUCCESS && tts.setLanguage(Locale.ITALY) >= android.speech.tts.TextToSpeech.LANG_AVAILABLE;
            Runnable go = waiting, stop = failed; waiting = failed = null;
            if (!voice) { tts.shutdown(); tts = null; if (stop != null) stop.run(); return; } // la prossima volta riprova: la voce italiana puo' essere installata nel frattempo
            usual = tts.getVoice();
            tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                @Override public void onStart(String i) { told(i, "start"); }
                @Override public void onDone(String i) { told(i, "done"); }
                @Override public void onError(String i) { told(i, "err"); }
            });
            if (go != null) go.run();
        }), engine.isEmpty() ? null : engine);
    }
    private List<android.speech.tts.Voice> italian() {
        List<android.speech.tts.Voice> l = new ArrayList<>(); Set<android.speech.tts.Voice> all = tts.getVoices();
        if (all != null) for (android.speech.tts.Voice v : all) if ("it".equals(new Locale(v.getLocale().getLanguage()).getLanguage()) || "ita".equals(v.getLocale().getLanguage())) if (!v.getFeatures().contains(android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) l.add(v);
        l.sort(Comparator.comparing(android.speech.tts.Voice::getName)); return l;
    }
    private void speak(String text, String id, String engine, String name, float rate) {
        ready(engine, () -> {
            android.speech.tts.Voice v = usual; for (android.speech.tts.Voice x : italian()) if (x.getName().equals(name)) v = x;
            if (v != null) tts.setVoice(v);
            tts.setSpeechRate(rate);
            if (tts.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, id) != android.speech.tts.TextToSpeech.SUCCESS) told(id, "err");
        }, () -> told(id, "err"));
    }
    /** Motori vocali del telefono e voci italiane di quello scelto: arrivano alla pagina in tgVoices(). */
    private void list(String engine) {
        ready(engine, () -> answer(true), () -> answer(false));
    }
    private void answer(boolean ok) {
        try {
            org.json.JSONArray m = new org.json.JSONArray(), l = new org.json.JSONArray();
            android.content.pm.PackageManager pm = app.getPackageManager();
            for (android.content.pm.ResolveInfo r : pm.queryIntentServices(new Intent("android.intent.action.TTS_SERVICE"), 0)) m.put(new org.json.JSONArray().put(r.serviceInfo.packageName).put(String.valueOf(r.loadLabel(pm))));
            if (ok) for (android.speech.tts.Voice v : italian()) l.put(new org.json.JSONArray().put(v.getName()).put(v.getQuality()).put(v.isNetworkConnectionRequired() ? 1 : 0));
            js("tgVoices(" + new org.json.JSONObject().put("motors", m).put("voices", l).put("ok", ok) + ")");
        } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
    }
    void quiet() { waiting = failed = null; if (tts != null && voice) tts.stop(); }

    void js(String code) { view.evaluateJavascript(code, null); }

    class Bridge {
        private SharedPreferences p() { return Alarms.prefs(app); }
        @JavascriptInterface public String load() { return p().getString("state", "null"); }
        @JavascriptInterface public void save(String s) { p().edit().putString("state", s).apply(); }
        @JavascriptInterface public String event() { return p().getString("event", "null"); }
        @JavascriptInterface public void alarms(String json) { Alarms.replace(app, json); }
        /** Volume delle sveglie da 0 a 100. Se il metodo manca, il pacchetto installato non sa suonare. */
        @JavascriptInterface public int ringVolume() { android.media.AudioManager m = app.getSystemService(android.media.AudioManager.class); int s = android.media.AudioManager.STREAM_ALARM; return 100 * m.getStreamVolume(s) / Math.max(1, m.getStreamMaxVolume(s)); }
        @JavascriptInterface public void openGame() { view.post(() -> onGame.run()); }
        /** Apre nel gioco la pagina Flotta con bersaglio e navi gia' scritti, come fanno i link del gioco. Non invia mai: solo questi parametri, solo numeri. */
        @JavascriptInterface public void go(String q) {
            if (q != null && q.length() < 600 && q.matches("(&(cp|galaxy|system|position|type|mission|am2\\d\\d)=\\d{1,10})+")) view.post(() -> onGo.accept(q));
        }
        @JavascriptInterface public void bar(String t, String s, String next) {
            p().edit().putString("next", next).remove("trial").apply(); // la pagina è partita: l'aggiornamento funziona
            view.post(() -> { title = t; sub = s; for (Runnable r : new ArrayList<>(onBar)) r.run(); });
        }
        private boolean enabled(String key) { String on = Settings.Secure.getString(app.getContentResolver(), key); return on != null && on.contains(app.getPackageName() + "/"); }
        @JavascriptInterface public boolean canListen() { return enabled("enabled_notification_listeners"); }
        @JavascriptInterface public void update() { view.post(() -> Updater.check(app, true, Core.this::load)); }
        @JavascriptInterface public boolean lite() {
            return app.getPackageManager().resolveService(new Intent(app, Watcher.class), 0) == null;
        }
        /** Autopilota: minuti al prossimo giro, negativo per spegnerlo. */
        @JavascriptInterface public void pilot(int minutes) { Pilot.schedule(app, minutes); }
        /** Questa parte Android sa inviare anche spiate e attacchi e aprire Messaggi e Galassia. */
        @JavascriptInterface public boolean pilotRaids() { return true; }
        /** {running, next, battery}: serve alla schermata per dire cosa sta succedendo davvero. */
        @JavascriptInterface public String pilotState() { return Pilot.state(app); }
        @SuppressLint("BatteryLife") @JavascriptInterface public void askBattery() { open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:" + app.getPackageName()))); }
        @JavascriptInterface public void pilotNow() { view.post(() -> Pilot.run(app, true)); }
        /** Guardia attacchi: minuti tra un controllo e l'altro, 0 per spegnerla. */
        @JavascriptInterface public void guard(int minutes) { Guard.start(app, minutes); }
        /** Dal pacchetto 3.12 le notifiche dell'autopilota sono mute e un attacco gestito da lui non suona. */
        @JavascriptInterface public boolean hush() { return true; }
        @JavascriptInterface public String guardState() { return p().getString("guardState", "null"); }
        @JavascriptInterface public boolean listens() { return app.getPackageManager().resolveService(new Intent(app, Listener.class), 0) != null; }
        @JavascriptInterface public boolean canSee() { return enabled("enabled_accessibility_services"); }
        @JavascriptInterface public void askListen() { open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
        @JavascriptInterface public void askSee() { open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); }
        @JavascriptInterface public void share(String s) { open(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, s), "Diagnostica")); }
        /** Giro automatico: pezzi gia' cifrati dalla pagina, sempre e solo verso ntfy.sh. L'esito torna a mailed(): vuoto se sono partiti tutti. */
        @JavascriptInterface public void post(String code, String json) {
            new Thread(() -> {
                String no = "";
                try {
                    org.json.JSONArray a = new org.json.JSONArray(json);
                    if (!code.matches("c[0-9a-f]{24}") || a.length() > 12) throw new IOException("richiesta non valida");
                    for (int i = 0; i < a.length(); i++) send(code, a.getString(i).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                }
                catch (IOException | org.json.JSONException e) { no = e instanceof java.net.UnknownHostException ? "internet non disponibile" : String.valueOf(e.getMessage()); }
                String r = org.json.JSONObject.quote(no);
                main.post(() -> js("mailed(" + r + ")")); // non view.post: ad app chiusa la pagina e' staccata e la risposta arriverebbe solo alla riapertura
            }).start();
        }
        /** Dal pacchetto 3.18: legge una sezione o una discussione del forum ufficiale, con l'accesso salvato sul telefono. Solo lettura, solo quel sito. La pagina arriva a forumGot(richiesta, esito, testo). */
        @JavascriptInterface public void forum(String path, int id) {
            if (path == null || !path.matches("index\\.php\\?(board|thread)/\\d{1,7}/")) return;
            new Thread(() -> {
                int code = 0; String t = "";
                try {
                    java.net.URL u = new java.net.URL("https://" + FORUM + "/" + path);
                    for (int i = 0; i < 4; i++) {
                        java.net.HttpURLConnection h = (java.net.HttpURLConnection) u.openConnection();
                        try {
                            h.setConnectTimeout(10000); h.setReadTimeout(15000); h.setInstanceFollowRedirects(false); h.setRequestProperty("User-Agent", agent);
                            CookieManager jar = CookieManager.getInstance(); String c = jar.getCookie(u.toString()); if (c != null) h.setRequestProperty("Cookie", c);
                            code = h.getResponseCode();
                            for (java.util.Map.Entry<String, java.util.List<String>> e : h.getHeaderFields().entrySet()) if ("set-cookie".equalsIgnoreCase(e.getKey())) for (String v : e.getValue()) jar.setCookie("https://" + FORUM + "/", v);
                            String to = h.getHeaderField("Location");
                            if (code / 100 == 3 && to != null) { u = new java.net.URL(u, to); if (!"https".equals(u.getProtocol()) || !FORUM.equals(u.getHost())) { code = 403; break; } continue; } // i cookie non escono mai dal forum
                            if (code == 200) try (InputStream in = h.getInputStream()) {
                                java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
                                while ((n = in.read(b)) > 0 && o.size() < 1500000) o.write(b, 0, n);
                                t = o.toString("UTF-8");
                            }
                            break;
                        } finally { h.disconnect(); }
                    }
                } catch (IOException e) { code = 0; }
                String r = "forumGot(" + id + "," + code + "," + org.json.JSONObject.quote(t).replace("\u2028", " ").replace("\u2029", " ") + ")";
                main.post(() -> js(r));
            }).start();
        }
        /** Apre il forum nell'app, per entrare una volta col proprio account. */
        @JavascriptInterface public void openForum() { view.post(() -> onForum.run()); }
        private void send(String code, byte[] b) throws IOException {
            java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL("https://ntfy.sh/" + code).openConnection();
            h.setConnectTimeout(10000); h.setReadTimeout(15000); h.setDoOutput(true); h.setRequestProperty("Content-Type", "text/plain");
            try {
                try (java.io.OutputStream o = h.getOutputStream()) { o.write(b); }
                int s = h.getResponseCode();
                if (s != 200) throw new IOException(s == 429 ? "limite giornaliero del servizio raggiunto" : "il servizio risponde " + s);
            } finally { h.disconnect(); }
        }
        /** Dal pacchetto 3.16: legge ad alta voce. L'esito torna a tgVoice(id, 'start' | 'done' | 'err'). */
        @JavascriptInterface public void say(String text, int id) { sayAs(text, id, "", "", 1.06f); }
        /** Dal pacchetto 3.17: motore, voce e velocita' scelti nella pagina. */
        @JavascriptInterface public void sayAs(String text, int id, String engine, String name, float rate) { view.post(() -> speak(text.substring(0, Math.min(text.length(), 1500)), String.valueOf(id), engine, name, Math.max(.5f, Math.min(2f, rate)))); }
        @JavascriptInterface public void askVoices(String engine) { view.post(() -> list(engine)); }
        @JavascriptInterface public void quiet() { view.post(Core.this::quiet); }
        private void open(Intent i) {
            try { app.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (ActivityNotFoundException e) { view.post(() -> Toast.makeText(app, "Schermata non disponibile su questo telefono", Toast.LENGTH_LONG).show()); }
        }
    }
}
