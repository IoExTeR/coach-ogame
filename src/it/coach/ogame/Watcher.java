package it.coach.ogame;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.os.*;
import android.view.*;
import android.view.accessibility.*;
import android.widget.TextView;
import java.util.List;
import org.json.*;

/** Riconosce OGame nell'app ufficiale o nel browser, legge i testi e mostra la mossa. Non esegue mai azioni sullo schermo. */
public class Watcher extends AccessibilityService {
    private static final String APP = Listener.GAME;
    private static final String[] URL_BARS = {"com.android.chrome:id/url_bar", "org.mozilla.firefox:id/mozac_browser_toolbar_url_view", "com.sec.android.app.sbrowser:id/location_bar_edit_text"};
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable bar = this::draw, look = this::look;
    private WindowManager wm;
    private TextView box;
    private WindowManager.LayoutParams lp;
    private String last = "", urlPkg = "";

    @Override protected void onServiceConnected() { wm = getSystemService(WindowManager.class); Core.get(this).onBar.add(bar); }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) { if (box == null) { main.removeCallbacks(look); main.postDelayed(look, 300); } }
    @Override public void onInterrupt() {}
    @Override public void onDestroy() { main.removeCallbacks(look); if (wm != null) { Core.get(this).onBar.remove(bar); hide(); } super.onDestroy(); }

    private void look() {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        String pkg = root == null || root.getPackageName() == null ? "" : root.getPackageName().toString();
        if (!isGame(root, pkg)) { hide(); return; }
        show();
        JSONArray t = new JSONArray();
        collect(root, t, 0);
        if (!t.toString().equals(last)) {
            last = t.toString();
            try { Core.get(this).js("fromScreen(" + JSONObject.quote(new JSONObject().put("from", pkg.equals(APP) ? "app" : "browser").put("texts", t).toString()) + ")"); }
            catch (JSONException x) { throw new IllegalStateException(x); }
        }
        main.postDelayed(look, 2000);
    }

    private boolean isGame(AccessibilityNodeInfo root, String pkg) {
        if (pkg.equals(APP)) return true;
        for (String id : URL_BARS) if (id.startsWith(pkg + ":")) {
            List<AccessibilityNodeInfo> n = root.findAccessibilityNodeInfosByViewId(id);
            if (n.isEmpty()) return pkg.equals(urlPkg); // barra nascosta dallo scorrimento: vale l'ultimo indirizzo visto
            boolean game = String.valueOf(n.get(0).getText()).contains("ogame.gameforge.com");
            urlPkg = game ? pkg : "";
            return game;
        }
        return false;
    }

    private void collect(AccessibilityNodeInfo n, JSONArray out, int depth) {
        if (n == null || n.isPassword() || depth > 60 || out.length() > 800) return;
        CharSequence s = n.getText() != null && n.getText().length() > 0 ? n.getText() : n.getContentDescription();
        if (s != null && s.length() > 0 && s.length() < 120 && !n.isEditable()) out.put(s.toString());
        for (int i = 0; i < n.getChildCount(); i++) collect(n.getChild(i), out, depth + 1);
    }

    private void draw() { if (box != null) { Core c = Core.get(this); box.setText(c.title + "\n" + c.sub); } }
    private void hide() { if (box != null) { wm.removeView(box); box = null; last = ""; } }

    private void show() {
        if (box != null) return;
        float d = getResources().getDisplayMetrics().density;
        box = new TextView(this);
        box.setTextColor(0xFFE8EEF6); box.setBackgroundColor(0xF0172333); box.setTextSize(14); box.setMaxLines(3);
        box.setPadding((int) (12 * d), (int) (8 * d), (int) (12 * d), (int) (8 * d));
        if (lp == null) {
            lp = new WindowManager.LayoutParams(-1, -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.TOP; lp.y = (int) (90 * d);
        }
        int slop = ViewConfiguration.get(this).getScaledTouchSlop();
        box.setOnClickListener(v -> startActivity(new Intent(this, MainActivity.class).putExtra("coach", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)));
        box.setOnTouchListener(new View.OnTouchListener() {
            float from; int y; boolean moved;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN: from = e.getRawY(); y = lp.y; moved = false; break;
                    case MotionEvent.ACTION_MOVE:
                        moved |= Math.abs(e.getRawY() - from) > slop;
                        if (moved) { lp.y = Math.max(0, y + (int) (e.getRawY() - from)); wm.updateViewLayout(v, lp); }
                        break;
                    case MotionEvent.ACTION_UP: if (!moved) v.performClick(); break;
                }
                return true;
            }
        });
        draw();
        wm.addView(box, lp);
    }
}
