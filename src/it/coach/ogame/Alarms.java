package it.coach.ogame;

import android.app.*;
import android.content.*;
import android.os.Build;
import org.json.*;

/** Tiene la lista degli avvisi e la riprogramma dopo un riavvio del telefono. */
public class Alarms extends BroadcastReceiver {
    static final long DAY = 86400000L;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("coach", Context.MODE_PRIVATE); }

    static PendingIntent pending(Context c, int id) {
        return PendingIntent.getBroadcast(c, id, new Intent(c, Alarms.class).setAction("ring").putExtra("id", id),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static synchronized void replace(Context c, String json) {
        try {
            JSONArray old = new JSONArray(prefs(c).getString("alarms", "[]")), now = new JSONArray(json);
            for (int i = now.length(); i < old.length(); i++) c.getSystemService(AlarmManager.class).cancel(pending(c, i));
            prefs(c).edit().putString("alarms", json).apply();
            for (int i = 0; i < now.length(); i++) set(c, i, now.getJSONObject(i));
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }

    static void set(Context c, int id, JSONObject a) throws JSONException {
        AlarmManager m = c.getSystemService(AlarmManager.class);
        long at = a.getLong("at");
        boolean exact = Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms();
        // la sveglia usa il canale di Android per le sveglie: non viene rimandata dal risparmio energetico
        if (a.optInt("ring") > 0 && exact) m.setAlarmClock(new AlarmManager.AlarmClockInfo(at, PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).putExtra("coach", true), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)), pending(c, id));
        else if (exact) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c, id));
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c, id));
    }

    /** Sveglia immediata dallo sfondo: passa da AlarmManager, l'unica via da cui Android lascia sempre partire il suono. */
    static void now(Context c, String title, String text) {
        AlarmManager m = c.getSystemService(AlarmManager.class);
        PendingIntent p = PendingIntent.getBroadcast(c, 9998, new Intent(c, Alarms.class).setAction("now").putExtra("title", title).putExtra("text", text), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setAlarmClock(new AlarmManager.AlarmClockInfo(System.currentTimeMillis() + 500, null), p);
        else Ring.start(c, title, text);
    }

    @Override public void onReceive(Context c, Intent in) {
        if ("guard".equals(in.getAction())) { Guard.run(c.getApplicationContext(), goAsync()); return; }
        if ("pilot".equals(in.getAction())) { Pilot.run(c, false); return; }
        if ("now".equals(in.getAction())) { Ring.start(c, in.getStringExtra("title"), in.getStringExtra("text")); return; }
        synchronized (Alarms.class) {
            try {
                JSONArray all = new JSONArray(prefs(c).getString("alarms", "[]"));
                boolean ring = "ring".equals(in.getAction());
                if (!ring) { Guard.schedule(c, 0); if (Pilot.on(c)) Pilot.schedule(c, 2); } // telefono riavviato o app aggiornata
                for (int i = 0; i < all.length(); i++) {
                    JSONObject a = all.getJSONObject(i);
                    if (ring && i != in.getIntExtra("id", -1)) continue;
                    if (a.optBoolean("done")) continue;
                    // dopo un riavvio gli avvisi scaduti suonano subito
                    if (a.getLong("at") <= System.currentTimeMillis() + 1000) {
                        show(c, a.optInt("nid", i), a);
                        // 1: suona se non stai già usando l'app. 2: suona sempre. Mai per avvisi vecchi, per esempio dopo un riavvio
                        int r = a.optInt("ring"); boolean fresh = System.currentTimeMillis() - a.getLong("at") < 600000;
                        if (fresh && (r > 1 || (r == 1 && !MainActivity.visible))) Ring.start(c, a.getString("title"), a.getString("text"));
                        if (!a.optBoolean("daily")) { a.put("done", true); continue; }
                        long at = a.getLong("at");
                        while (at <= System.currentTimeMillis() + 1000) at += DAY;
                        a.put("at", at);
                    }
                    set(c, i, a);
                }
                prefs(c).edit().putString("alarms", all.toString()).commit();
            } catch (JSONException e) { android.util.Log.e("Coach", "avvisi non leggibili", e); }
        }
    }

    static void show(Context c, int id, JSONObject a) throws JSONException {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        boolean mute = a.optBoolean("quiet") || a.optBoolean("calm");
        m.createNotificationChannel(mute ? new NotificationChannel("quiet", "Cosa fa l'autopilota e messaggi", NotificationManager.IMPORTANCE_LOW) : new NotificationChannel("coach", "Costruzioni e flotta", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).putExtra("coach", true), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        m.notify(id, new Notification.Builder(c, mute ? "quiet" : "coach").setSmallIcon(R.drawable.icon).setContentTitle(a.getString("title"))
                .setContentText(a.getString("text")).setStyle(new Notification.BigTextStyle().bigText(a.getString("text"))).setContentIntent(open).setAutoCancel(true).build());
    }
}
