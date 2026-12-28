package it.coach.ogame;

import android.app.Activity;
import android.content.Intent;
import android.os.*;
import android.view.*;
import android.widget.*;

/** Schermata della sveglia, visibile anche con il telefono bloccato. */
public class RingActivity extends Activity {
    private final Runnable close = this::finish;
    private TextView title, text;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        int d = (int) (getResources().getDisplayMetrics().density * 24);
        LinearLayout v = new LinearLayout(this);
        v.setOrientation(LinearLayout.VERTICAL); v.setGravity(Gravity.CENTER); v.setPadding(d, d, d, d); v.setBackgroundColor(0xFF0D141E);
        title = new TextView(this); title.setTextSize(28); title.setTextColor(0xFFFFB454); title.setGravity(Gravity.CENTER);
        text = new TextView(this); text.setTextSize(18); text.setTextColor(0xFFE8EEF6); text.setGravity(Gravity.CENTER); text.setPadding(0, d / 2, 0, d);
        Button stop = new Button(this), open = new Button(this);
        stop.setText("Ferma"); stop.setTextSize(20); stop.setOnClickListener(x -> { Ring.stop(this); finish(); });
        open.setText("Apri il coach"); open.setTextSize(20); open.setOnClickListener(x -> { Ring.stop(this); startActivity(new Intent(this, MainActivity.class).putExtra("coach", true)); finish(); });
        v.addView(title); v.addView(text); v.addView(open, new LinearLayout.LayoutParams(-1, d * 3)); v.addView(stop, new LinearLayout.LayoutParams(-1, d * 3));
        setContentView(v); fill(getIntent()); Ring.onStop = close;
    }
    private void fill(Intent i) { title.setText(i.getStringExtra("title")); text.setText(i.getStringExtra("text")); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); fill(i); }
    @Override protected void onDestroy() { if (Ring.onStop == close) Ring.onStop = () -> {}; super.onDestroy(); }
}
