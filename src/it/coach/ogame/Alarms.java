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
        if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c, id));
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c, id));
    }

    @Override public void onReceive(Context c, Intent in) {
        synchronized (Alarms.class) {
            try {
                JSONArray all = new JSONArray(prefs(c).getString("alarms", "[]"));
                boolean ring = "ring".equals(in.getAction());
                for (int i = 0; i < all.length(); i++) {
                    JSONObject a = all.getJSONObject(i);
                    if (ring && i != in.getIntExtra("id", -1)) continue;
                    if (a.optBoolean("done")) continue;
                    // dopo un riavvio gli avvisi scaduti suonano subito
                    if (a.getLong("at") <= System.currentTimeMillis() + 1000) {
                        show(c, i, a);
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
        m.createNotificationChannel(new NotificationChannel("coach", "Costruzioni e flotta", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).putExtra("coach", true), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        m.notify(id, new Notification.Builder(c, "coach").setSmallIcon(R.drawable.icon).setContentTitle(a.getString("title"))
                .setContentText(a.getString("text")).setStyle(new Notification.BigTextStyle().bigText(a.getString("text"))).setContentIntent(open).setAutoCancel(true).build());
    }
}
