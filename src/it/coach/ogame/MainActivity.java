package it.coach.ogame;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;

/** Sopra il gioco, sotto la striscia del coach. Il coach completo si apre toccando la striscia. */
public class MainActivity extends Activity {
    static boolean visible;
    private static long touched;
    static boolean busy() { return visible && SystemClock.uptimeMillis() - touched < 45000; }
    @Override public void onUserInteraction() { touched = SystemClock.uptimeMillis(); }
    static Runnable refresh = () -> {}; // dopo un giro dell'autopilota la pagina aperta è vecchia
    private static final String GAME_HOST = "s\\d+-[a-z]+\\.ogame\\.gameforge\\.com";
    private WebView game, coach; // game = finestra in primo piano, le altre restano in windows
    private final java.util.ArrayList<WebView> windows = new java.util.ArrayList<>();
    private FrameLayout top;
    private Core core;
    private final Runnable bar = this::drawBar;
    private TextView title, sub;
    private boolean resumed;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable poll = new Runnable() {
        @Override public void run() { if (!resumed) return; read(); main.postDelayed(this, 3000); }
    };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        game = window();

        core = Core.get(this); core.attach(this); core.onGame = () -> panel(false); core.onGo = this::prepare; core.onForum = this::forum;
        coach = core.view;
        if (coach.getParent() != null) ((ViewGroup) coach.getParent()).removeView(coach);
        coach.setVisibility(View.INVISIBLE);

        top = new FrameLayout(this);
        top.addView(game); top.addView(coach);
        int d = (int) (getResources().getDisplayMetrics().density * 12);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL); box.setPadding(d, d * 2 / 3, d, d * 2 / 3); box.setBackgroundColor(0xFF172333);
        title = line(17, 0xFFFFB454, 1); sub = line(14, 0xFFE8EEF6, 2);
        box.addView(title); box.addView(sub);
        box.setOnClickListener(v -> panel(coach.getVisibility() != View.VISIBLE));
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.addView(top, new LinearLayout.LayoutParams(-1, 0, 1)); root.addView(box, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);

        refresh = () -> { game.evaluateJavascript("(()=>{const m=document.querySelector('meta[name=ogame-planet-id]'),u=new URL(location.href),c=u.searchParams.get('component');if(m&&c&&c!='fleetdispatch'){u.searchParams.set('cp',m.content);u.hash='';location.replace(u.href)}})()", null); }; // si torna sul pianeta che stavi guardando
        core.onBar.add(bar); bar.run();
        if (b == null || game.restoreState(b) == null) game.loadUrl("https://lobby.ogame.gameforge.com/it_IT/hub");
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        openFrom(getIntent());
    }

    /** Una finestra del gioco. La lobby apre l'universo in una finestra nuova e la guida da quella vecchia: devono restare vive entrambe. */
    private WebView window() {
        WebView w = new WebView(this);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(true); s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String k = r.getUrl().getScheme();
                return !"https".equals(k) && !"about".equals(k);
            }
            // subito, senza aspettare il controllo periodico: evita il lampo della vista desktop
            @Override public void onPageCommitVisible(WebView v, String url) { if (v == game) read(); }
            @Override public void onPageFinished(WebView v, String url) { if (v == game) read(); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && v == game) { title.setText("Pagina non caricata"); sub.setText(e.getDescription() + ". Controlla internet, poi torna indietro e riprova."); }
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onCreateWindow(WebView from, boolean dialog, boolean gesture, Message result) {
                WebView n = window();
                game = n;
                top.addView(n, top.indexOfChild(coach));
                ((WebView.WebViewTransport) result.obj).setWebView(n);
                result.sendToTarget();
                return true;
            }
            @Override public void onCloseWindow(WebView v) { close(v); }
        });
        windows.add(w);
        return w;
    }

    private void close(WebView w) {
        if (windows.size() < 2 || !windows.remove(w)) return;
        top.removeView(w); w.destroy();
        game = windows.get(windows.size() - 1);
    }

    private TextView line(int sp, int color, int max) {
        TextView t = new TextView(this);
        t.setTextSize(sp); t.setTextColor(color); t.setMaxLines(max); t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        return t;
    }

    private void drawBar() { title.setText(core.title); sub.setText(core.sub); }

    private void panel(boolean open) {
        coach.setVisibility(open ? View.VISIBLE : View.INVISIBLE);
        if (open) coach.evaluateJavascript("tab='plan';draw();scrollTo(0,0)", null);
    }

    private void prepare(String q) {
        String url = game.getUrl(), host = url == null ? null : Uri.parse(url).getHost();
        if (host == null || !host.matches(GAME_HOST)) { Toast.makeText(this, "Entra prima nel tuo universo", Toast.LENGTH_LONG).show(); return; }
        panel(false);
        game.loadUrl("https://" + host + "/game/index.php?page=ingame&component=fleetdispatch" + q);
    }

    /** Il forum in una finestra a parte: Indietro torna al gioco. */
    private void forum() {
        WebView n = window(); game = n; top.addView(n, top.indexOfChild(coach)); panel(false);
        n.loadUrl("https://" + Core.FORUM + "/wcf/index.php?login/"); title.setText("Forum di OGame"); sub.setText("Entra col tuo account, poi torna indietro");
    }

    private void openFrom(Intent i) { if (i.getBooleanExtra("coach", false)) coach.postDelayed(() -> panel(true), 600); }

    private void read() {
        String url = game.getUrl(), host = url == null ? null : Uri.parse(url).getHost();
        if (host == null || !host.matches(GAME_HOST)) return;
        Guard.host(getApplicationContext(), host);
        game.evaluateJavascript(core.reader, r -> { if (r != null && r.startsWith("\"")) coach.evaluateJavascript("fromGame(" + r + ")", null); });
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); openFrom(i); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); game.saveState(b); }
    @Override protected void onResume() { super.onResume(); resumed = true; visible = true; touched = SystemClock.uptimeMillis(); Ring.stop(this); for (WebView w : windows) w.onResume(); main.removeCallbacks(poll); main.postDelayed(poll, 1000); Updater.check(getApplicationContext(), false, core::load); }
    @Override protected void onPause() { core.quiet(); resumed = false; visible = false; if (Pilot.on(this)) Pilot.soon(this); main.removeCallbacks(poll); for (WebView w : windows) w.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
    @Override protected void onDestroy() { core.onBar.remove(bar); refresh = () -> {}; if (coach.getParent() == top) top.removeView(coach); core.detach(this); top.removeAllViews(); for (WebView w : windows) w.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() {
        if (coach.getVisibility() == View.VISIBLE) panel(false); else if (game.canGoBack()) game.goBack(); else if (windows.size() > 1) close(game); else super.onBackPressed();
    }
}
