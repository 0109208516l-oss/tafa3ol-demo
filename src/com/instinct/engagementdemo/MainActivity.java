package com.instinct.engagementdemo;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * التطبيق كله شاشة واحدة: WebView بيفتح صفحة محفوظة جوه الـ APK.
 * مفيش نت، مفيش أي اتصال بأي حساب.
 */
public class MainActivity extends Activity {

    private WebView web;
    private String pending;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0d1117"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);   // الشبكة مقفولة من جوه الويب فيو كمان
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        // لازم true عشان الويب فيو يحترم <meta viewport> ويستخدم عرض الشاشة
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (pending != null) {
                    view.evaluateJavascript(pending, null);
                    pending = null;
                }
            }
        });

        // أندرويد 15 بيرسم التطبيق تحت شرايط النظام، فبنسيب مسافة فوق وتحت
        web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                int top, bottom, left, right;
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets b = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    top = b.top; bottom = b.bottom; left = b.left; right = b.right;
                } else {
                    top = insets.getSystemWindowInsetTop();
                    bottom = insets.getSystemWindowInsetBottom();
                    left = insets.getSystemWindowInsetLeft();
                    right = insets.getSystemWindowInsetRight();
                }
                v.setPadding(left, top, right, bottom);
                return insets;
            }
        });

        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        pending = scriptFor(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String js = scriptFor(intent);
        if (js != null) web.evaluateJavascript(js, null);
    }

    /**
     * تحكم بسيط من برّه (بيستخدمه فحص التطبيق قبل التسليم):
     * screen / mode / action / speed
     */
    private String scriptFor(Intent i) {
        if (i == null) return null;
        StringBuilder js = new StringBuilder();
        String screen = i.getStringExtra("screen");
        String mode = i.getStringExtra("mode");
        String action = i.getStringExtra("action");
        String speed = i.getStringExtra("speed");

        if (screen != null && screen.matches("[a-z]+")) {
            js.append("App.show('").append(screen).append("');");
        }
        if (mode != null && mode.matches("[a-z]+")) {
            js.append("App.setMode('").append(mode).append("');");
        }
        if (speed != null && speed.matches("[0-9]{1,5}")) {
            js.append("App.setSpeed(").append(speed).append(");");
        }
        if ("run".equals(action)) {
            js.append("App.run();");
        } else if ("reset".equals(action)) {
            js.append("App.reset();");
        } else if ("both".equals(action)) {
            js.append("App.runBoth();");
        }
        return js.length() == 0 ? null : js.toString();
    }
}
