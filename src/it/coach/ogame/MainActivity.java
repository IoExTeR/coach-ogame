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
    private static final String GAME_HOST = "s\\d+-[a-z]+\\.ogame\\.gameforge\\.com";
    private WebView game, coach;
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
        game = new WebView(this);
        WebSettings s = game.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(game, true);
        game.setWebChromeClient(new WebChromeClient());
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !"https".equals(r.getUrl().getScheme()); }
        });

        core = Core.get(this); core.attach(this); core.onGame = () -> panel(false);
        coach = core.view;
        if (coach.getParent() != null) ((ViewGroup) coach.getParent()).removeView(coach);
        coach.setVisibility(View.INVISIBLE);

        FrameLayout top = new FrameLayout(this);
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

        core.onBar.add(bar); bar.run();
        if (b == null || game.restoreState(b) == null) game.loadUrl("https://lobby.ogame.gameforge.com/it_IT/hub");
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        openFrom(getIntent());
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

    private void openFrom(Intent i) { if (i.getBooleanExtra("coach", false)) coach.postDelayed(() -> panel(true), 600); }

    private void read() {
        String url = game.getUrl(), host = url == null ? null : Uri.parse(url).getHost();
        if (host == null || !host.matches(GAME_HOST)) return;
        game.evaluateJavascript(core.reader, r -> { if (r != null && r.startsWith("\"")) coach.evaluateJavascript("fromGame(" + r + ")", null); });
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); openFrom(i); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); game.saveState(b); }
    @Override protected void onResume() { super.onResume(); resumed = true; game.onResume(); main.removeCallbacks(poll); main.postDelayed(poll, 1000); Updater.check(getApplicationContext(), core::load); }
    @Override protected void onPause() { resumed = false; main.removeCallbacks(poll); game.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
    @Override protected void onDestroy() { core.onBar.remove(bar); if (coach.getParent() == game.getParent()) ((ViewGroup) game.getParent()).removeView(coach); core.detach(this); game.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() {
        if (coach.getVisibility() == View.VISIBLE) panel(false); else if (game.canGoBack()) game.goBack(); else super.onBackPressed();
    }
}
