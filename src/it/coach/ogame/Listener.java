package it.coach.ogame;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.*;
import java.util.regex.Pattern;
import org.json.*;

/** Legge solo le notifiche dell'app ufficiale di OGame e aggiunge il consiglio del coach. Per gli attacchi fa suonare la sveglia. */
public class Listener extends NotificationListenerService {
    static final String GAME = "com.gameforge.ogameandroid";
    static final String SAVE = "Fai partire flotta e risorse verso un altro pianeta prima dell'impatto, poi spendi quello che resta.";
    static final Pattern SURE = Pattern.compile("nemic|ostil|hostile|enemy|sotto attacco|under attack", Pattern.CASE_INSENSITIVE);
    static final Pattern MINE = Pattern.compile("ritorn|rientr|tornat|return", Pattern.CASE_INSENSITIVE);
    static final Pattern ATTACK = Pattern.compile("attacc|attack|nemic|ostil|hostile", Pattern.CASE_INSENSITIVE);

    /** Un attacco verso di te, non una tua flotta che rientra. Nel dubbio suona. */
    static boolean attack(String s) { return SURE.matcher(s).find() || ATTACK.matcher(s).find() && !MINE.matcher(s).find(); }

    @Override public void onNotificationPosted(StatusBarNotification n) {
        if (!GAME.equals(n.getPackageName()) || (n.getNotification().flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle x = n.getNotification().extras;
        CharSequence big = x.getCharSequence(Notification.EXTRA_BIG_TEXT), small = x.getCharSequence(Notification.EXTRA_TEXT);
        String title = String.valueOf(x.getCharSequence(Notification.EXTRA_TITLE, "OGame")), text = big != null ? big.toString() : small != null ? small.toString() : "";
        boolean attack = attack(title + " " + text);
        String next = Alarms.prefs(this).getString("next", "");
        if (!attack && next.isEmpty()) return;
        try {
            JSONObject old = new JSONObject(Alarms.prefs(this).getString("event", "{}")); // Android ripete la stessa notifica quando viene aggiornata
            if (title.equals(old.optString("title")) && text.equals(old.optString("text")) && Math.abs(n.getPostTime() - old.optLong("at")) < 300000) return;
            Alarms.prefs(this).edit().putString("event", new JSONObject().put("title", title).put("text", text).put("at", n.getPostTime()).put("attack", attack).toString()).apply();
            Alarms.show(this, attack ? 901 : 900, new JSONObject().put("title", attack ? "Possibile attacco: cosa fare" : "Prossima mossa")
                    .put("text", attack ? SAVE : next));
            if (attack && !MainActivity.visible && !"off".equals(new JSONObject(Alarms.prefs(this).getString("state", "{}")).optString("ring"))) Alarms.now(this, "Possibile attacco", SAVE);
        } catch (JSONException e) { android.util.Log.e("Coach", "notifica non leggibile", e); }
    }
}
