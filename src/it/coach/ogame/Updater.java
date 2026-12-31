package it.coach.ogame;

import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.util.Log;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.*;
import java.security.cert.CertificateFactory;
import java.util.*;
import org.json.*;

/** Scarica le nuove versioni di pagine e strategia. Accetta solo pacchetti firmati con la stessa chiave dell'app. */
class Updater {
    static final String URL = "https://raw.githubusercontent.com/IoExTeR/coach-ogame/main/bundle.json";
    static final int BUILT_IN = 121, NATIVE = 3; // versione inclusa nell'APK e versione della parte Android
    private static final List<String> FILES = Arrays.asList("index.html", "engine.js", "app.js", "read.js");
    private static long last;

    static File current(Context c) {
        SharedPreferences p = Alarms.prefs(c);
        int v = p.getInt("www", 0);
        if (v <= BUILT_IN) return null;
        if (p.getInt("trial", 0) == v) { // l'ultima volta non è partita: torno alla versione inclusa e non la riprendo
            p.edit().remove("www").remove("trial").putInt("bad", v).commit();
            return null;
        }
        File d = new File(c.getFilesDir(), "www" + v);
        for (String f : FILES) if (!new File(d, f).isFile()) return null;
        p.edit().putInt("trial", v).commit();
        return d;
    }

    /** say = richiesta dall'utente: controlla sempre e dice com'è andata. */
    static void check(Context c, boolean say, Runnable done) {
        if (!say && last != 0 && SystemClock.elapsedRealtime() - last < 300000) return;
        last = SystemClock.elapsedRealtime();
        new Thread(() -> {
            Handler main = new Handler(Looper.getMainLooper());
            String msg;
            try {
                boolean fresh = install(c, download());
                if (fresh) main.post(done);
                msg = fresh ? "Coach aggiornato" : "Nessuna novità per ora. Se ne è appena uscita una, riprova tra 5 minuti";
            }
            catch (IOException | JSONException | GeneralSecurityException | PackageManager.NameNotFoundException | IllegalArgumentException e) { Log.w("Coach", "nessun aggiornamento", e); msg = "Aggiornamento non riuscito: controlla internet e riprova"; }
            String m = msg;
            if (say) main.post(() -> android.widget.Toast.makeText(c, m, android.widget.Toast.LENGTH_LONG).show());
        }).start();
    }

    private static String download() throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(URL).openConnection();
        h.setConnectTimeout(10000); h.setReadTimeout(20000);
        try (InputStream in = h.getInputStream()) {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > 2000000) throw new IOException("troppo grande"); }
            return o.toString("UTF-8");
        } finally { h.disconnect(); }
    }

    static String verify(String body, PublicKey key) throws JSONException, GeneralSecurityException {
        JSONObject j = new JSONObject(body);
        String payload = j.getString("payload");
        Signature s = Signature.getInstance("SHA256withRSA");
        s.initVerify(key); s.update(payload.getBytes(StandardCharsets.UTF_8));
        if (!s.verify(Base64.getMimeDecoder().decode(j.getString("sig")))) throw new SignatureException("firma non valida");
        return payload;
    }

    @SuppressWarnings("deprecation")
    private static boolean install(Context c, String body) throws JSONException, GeneralSecurityException, IOException, PackageManager.NameNotFoundException {
        byte[] cert = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES).signatures[0].toByteArray();
        JSONObject p = new JSONObject(verify(body, CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(cert)).getPublicKey()));
        SharedPreferences prefs = Alarms.prefs(c);
        int v = p.getInt("version");
        if (v <= Math.max(BUILT_IN, prefs.getInt("www", 0)) || v == prefs.getInt("bad", 0) || p.getInt("needs") > NATIVE) return false;
        File d = new File(c.getFilesDir(), "www" + v);
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("cartella non creata");
        for (String f : FILES) Files.write(new File(d, f).toPath(), p.getJSONObject("files").getString(f).getBytes(StandardCharsets.UTF_8));
        prefs.edit().putInt("www", v).remove("trial").commit();
        return true;
    }
}
