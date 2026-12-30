package it.coach.ogame;

import android.app.*;
import android.content.*;
import android.os.*;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.*;
import org.json.*;

/** Guardia attacchi: ogni pochi minuti legge gli eventi del gioco con la sessione già aperta e suona se c'è un attacco. Legge soltanto. */
final class Guard {
    private static final long MIN = 60000;

    static void start(Context c, int minutes) {
        Alarms.prefs(c).edit().putInt("guard", minutes <= 0 ? 0 : Math.max(5, Math.min(60, minutes))).remove("guardRung").putInt("guardFail", 0).apply();
        if (minutes <= 0) c.getSystemService(AlarmManager.class).cancel(pending(c)); else schedule(c, 2000);
    }
    static void host(Context c, String host) { if (!host.equals(Alarms.prefs(c).getString("host", ""))) Alarms.prefs(c).edit().putString("host", host).apply(); }

    private static PendingIntent pending(Context c) { return PendingIntent.getBroadcast(c, 9997, new Intent(c, Alarms.class).setAction("guard"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    static void schedule(Context c, long in) {
        int every = Alarms.prefs(c).getInt("guard", 0); if (every <= 0) return;
        AlarmManager m = c.getSystemService(AlarmManager.class); long at = System.currentTimeMillis() + (in > 0 ? in : every * MIN);
        if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
    }

    /** Chiamata dalla sveglia di sistema. Prima programma il giro dopo, così un errore non ferma la guardia. */
    static void run(Context c, BroadcastReceiver.PendingResult done) {
        if (Alarms.prefs(c).getInt("guard", 0) <= 0) { done.finish(); return; }
        schedule(c, 0);
        String host = Alarms.prefs(c).getString("host", ""), base = "https://" + host + "/game/index.php?page=componentOnly&component=eventList&ajax=1";
        if (host.isEmpty()) { state(c, false, "Entra una volta nel tuo universo."); done.finish(); return; }
        String agent = WebSettings.getDefaultUserAgent(c);
        new Thread(() -> {
            try { check(c, base, agent); Alarms.prefs(c).edit().putInt("guardFail", 0).apply(); }
            catch (Expired e) { if (Pilot.mayEnter(c)) { state(c, false, "Il gioco ti ha disconnesso: provo a rientrare."); Pilot.schedule(c, 0); } else fail(c, "La sessione del gioco è scaduta: riapri OGame dal coach.", 1); }
            catch (IOException | JSONException | RuntimeException e) { android.util.Log.e("Coach", "guardia", e); fail(c, "Il gioco non risponde: controlla internet.", 3); }
            finally { done.finish(); }
        }).start();
    }

    private static class Expired extends IOException {}

    private static void check(Context c, String base, String agent) throws IOException, JSONException {
        String box = get(base + "&action=fetchEventBox&asJson=1", agent);
        JSONObject j; try { j = new JSONObject(box); } catch (JSONException e) { throw new Expired(); } // al posto dei dati è arrivata la pagina di accesso
        if (!j.has("hostile")) throw new Expired();
        SharedPreferences p = Alarms.prefs(c);
        if (j.optInt("hostile") == 0) { p.edit().remove("guardRung").apply(); state(c, true, "Nessun attacco."); return; }
        List<Hostile> all = Hostile.list(get(base, agent));
        long now = System.currentTimeMillis();
        JSONObject rung = new JSONObject(p.getString("guardRung", "{}")), next = new JSONObject();
        if (all.isEmpty()) { Hostile h = new Hostile(); h.id = "?"; h.mission = 1; all.add(h); } // nemici segnalati ma lista non leggibile: nel dubbio suona
        boolean calm = calm(p), late = false; String alarm = null, spy = null, seen = "";
        for (Hostile h : all) {
            // 1: appena scoperto. 2: seconda sveglia sotto i 10 minuti, se dalla prima ne sono passati almeno 3
            JSONObject was = rung.optJSONObject(h.id); int stage = was == null ? 0 : was.optInt("s"); long when = was == null ? 0 : was.optLong("t");
            boolean near = h.at > now && h.at - now < 10 * MIN, ring = stage == 0 || (stage == 1 && near && now - when > 3 * MIN && h.mission != 6);
            String where = (h.to.isEmpty() ? "" : " su " + h.to) + (h.clock.isEmpty() ? "" : " alle " + h.clock);
            if (h.mission == 6) { if (ring) spy = "Sonde in arrivo" + where + ". Spendi le risorse e fai partire la flotta."; }
            else { seen = "Attacco" + where + "."; if (ring && stage == 1 && p.getLong("pilotDone", 0) < when) late = true; if (ring && (stage == 0 || !calm || late) && alarm == null) alarm = "Attacco" + where + ". Apri il coach: ti prepara la fuga della flotta."; }
            next.put(h.id, new JSONObject().put("s", ring ? (near && !(calm && stage == 0) ? 2 : 1) : stage).put("t", ring ? now : when));
        }
        p.edit().putString("guardRung", next.toString()).apply();
        state(c, true, seen.isEmpty() ? "Ti stanno spiando." : seen);
        if (alarm != null) { if (Pilot.on(c)) Pilot.schedule(c, 0); // se il giocatore ha scelto la protezione automatica, la flotta parte subito
            boolean mute = calm && !late; // ci pensa l'autopilota: suona solo se dalla prima notifica nessun giro è riuscito
            if (mute) alarm = alarm.replace("Apri il coach: ti prepara la fuga della flotta.", "Ci pensa l'autopilota.");
            Alarms.show(c, 903, new JSONObject().put("title", "Sei sotto attacco").put("text", alarm).put("quiet", mute)); if (!mute) Alarms.now(c, "Sei sotto attacco", alarm); }
        else if (spy != null) Alarms.show(c, 904, new JSONObject().put("title", "Ti stanno spiando").put("text", spy).put("quiet", calm));
    }

    /** Protezione automatica accesa: lo decide il coach e lo scrive nel suo stato. */
    private static boolean calm(SharedPreferences p) {
        try { return Pilot.live(p) && new JSONObject(p.getString("state", "{}")).optBoolean("calm"); } catch (JSONException e) { return false; } // nel dubbio suona
    }

    private static String get(String url, String agent) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(8000); h.setReadTimeout(8000); h.setInstanceFollowRedirects(false);
            CookieManager jar = CookieManager.getInstance(); String cookie = jar.getCookie(url);
            if (cookie == null) throw new Expired();
            h.setRequestProperty("Cookie", cookie); h.setRequestProperty("User-Agent", agent); h.setRequestProperty("X-Requested-With", "XMLHttpRequest");
            int code = h.getResponseCode();
            for (Map.Entry<String, List<String>> e : h.getHeaderFields().entrySet()) if ("Set-Cookie".equalsIgnoreCase(e.getKey())) for (String v : e.getValue()) jar.setCookie(url, v); // il gioco rinnova la sessione
            if (code / 100 == 3 || code == 401 || code == 403) throw new Expired();
            if (code != 200) throw new IOException("HTTP " + code);
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192];
            try (InputStream i = h.getInputStream()) { for (int n; (n = i.read(b)) > 0 && o.size() < 2000000; ) o.write(b, 0, n); }
            return o.toString("UTF-8");
        } finally { h.disconnect(); }
    }

    /** Se la guardia non vede più il gioco lo dice una volta sola: di notte in silenzio, di giorno con la sveglia. */
    private static void fail(Context c, String why, int after) {
        SharedPreferences p = Alarms.prefs(c); int n = p.getInt("guardFail", 0) + 1; p.edit().putInt("guardFail", n).apply(); state(c, false, why);
        if (n != after) return;
        try { Alarms.show(c, 905, new JSONObject().put("title", "Guardia attacchi ferma").put("text", why)); } catch (JSONException e) { return; }
        if (!night(p)) Alarms.now(c, "Guardia attacchi ferma", why);
    }
    /** L'autopilota non riesce a entrare nel gioco: stesso avviso della guardia, una volta sola. */
    static void lost(Context c, String why) {
        SharedPreferences p = Alarms.prefs(c); if (p.getBoolean("lost", false)) return; p.edit().putBoolean("lost", true).apply();
        try { Alarms.show(c, 906, new JSONObject().put("title", "Autopilota fermo").put("text", why)); } catch (JSONException e) { return; }
        if (!night(p)) Alarms.now(c, "Autopilota fermo", why);
    }
    static void found(Context c) { Alarms.prefs(c).edit().remove("lost").apply(); }
    private static boolean night(SharedPreferences p) {
        String s = "", w = "";
        try { JSONObject j = new JSONObject(p.getString("state", "{}")); s = j.optString("sleep"); w = j.optString("wake"); } catch (JSONException e) { /* valgono gli orari predefiniti */ }
        int a = min(s, 23 * 60), b = min(w, 450), n = Calendar.getInstance().get(Calendar.HOUR_OF_DAY) * 60 + Calendar.getInstance().get(Calendar.MINUTE);
        return a < b ? n >= a && n < b : n >= a || n < b;
    }
    private static int min(String s, int d) { return s.matches("\\d{1,2}:\\d{2}") ? Integer.parseInt(s.split(":")[0]) * 60 + Integer.parseInt(s.split(":")[1]) : d; }

    private static void state(Context c, boolean ok, String msg) {
        try { Alarms.prefs(c).edit().putString("guardState", new JSONObject().put("at", System.currentTimeMillis()).put("ok", ok).put("msg", msg).toString()).apply(); }
        catch (JSONException e) { throw new IllegalStateException(e); }
    }
}
