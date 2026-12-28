package it.coach.ogame;

import java.util.*;
import java.util.regex.*;

/** Una flotta nemica letta dalla lista eventi del gioco. Senza dipendenze Android, così si prova da sola. */
final class Hostile {
    String id = "", clock = "", to = ""; int mission; long at;

    // parte solo dalle righe delle flotte: una riga di tabella esterna non deve inghiottire la prima
    private static final Pattern ROW = Pattern.compile("<tr\\b([^>]*class=[\"'][^\"'>]*(?:eventFleet|allianceAttack)[^>]*)>(.*?)</tr>", Pattern.DOTALL);

    static List<Hostile> list(String html) {
        List<Hostile> out = new ArrayList<>();
        for (Matcher m = ROW.matcher(html); m.find(); ) {
            String a = m.group(1), b = m.group(2);
            if ("true".equals(one(a, "data-return-flight=[\"'](\\w+)")) || !Pattern.compile("class=[\"'][^\"']*\\bhostile\\b").matcher(b).find()) continue;
            Hostile h = new Hostile();
            String t = one(a, "data-arrival-time=[\"'](\\d+)"), k = one(a, "data-mission-type=[\"'](\\d+)");
            h.at = t.isEmpty() ? 0 : Long.parseLong(t) * 1000; h.mission = k.isEmpty() ? 0 : Integer.parseInt(k);
            h.id = one(a, "\\bid=[\"']([^\"']+)"); if (h.id.isEmpty()) h.id = k + "@" + t;
            h.clock = one(b, "arrivalTime[^>]*>\\s*(\\d{1,2}:\\d{2})"); h.to = one(b.substring(Math.max(0, b.indexOf("destCoords"))), "\\[(\\d+:\\d+:\\d+)\\]");
            out.add(h);
        }
        return out;
    }
    private static String one(String s, String re) { Matcher m = Pattern.compile(re).matcher(s); return m.find() ? m.group(1) : ""; }
}
