package com.brokenfield.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Map;

/** Full-screen host for the game. Everything is served from the app's own assets; it never goes online. */
public class MainActivity extends Activity {
    // A secure origin, so modules, storage and motion sensors all work. Never actually requested.
    private static final String HOST = "appassets.androidplatform.net";
    private static final Map<String, String> TYPES = Map.of(
            "html", "text/html", "js", "text/javascript", "css", "text/css", "woff2", "font/woff2", "txt", "text/plain");
    private WebView web;
    private long lastCrash = -180_000;
    private int quickCrashes;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        start();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void start() {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(30, 155, 255));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        // Flicks that start near the edge are moves, not Android's back gesture.
        if (Build.VERSION.SDK_INT >= 29) {
            web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) ->
                    v.setSystemGestureExclusionRects(Collections.singletonList(new Rect(0, 0, r - l, b - t))));
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web.setWebViewClient(new Client());
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
        hideBars();
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String path = u.getPath();
            if (HOST.equals(u.getHost()) && path != null && !path.contains("..")) {
                String type = TYPES.getOrDefault(path.substring(path.lastIndexOf('.') + 1), "application/octet-stream");
                try {
                    return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, getAssets().open("www" + path));
                } catch (IOException ignored) { /* falls through to 404 */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Usually Android reclaiming memory while we were in the background: start afresh.
            // If it keeps dying in front of the player, the web engine itself is broken, so say so.
            setContentView(new View(MainActivity.this));
            v.destroy();
            long now = SystemClock.elapsedRealtime();
            quickCrashes = now - lastCrash < 180_000 ? quickCrashes + 1 : 0;
            lastCrash = now;
            if (quickCrashes < 2) start(); else {
                Toast.makeText(MainActivity.this, R.string.webview_broken, Toast.LENGTH_LONG).show();
                web = null;
                finish();
            }
            return true;
        }
    }

    private void back() {
        if (web == null) return;
        web.evaluateJavascript("!!(window.onAndroidBack && window.onAndroidBack())", used -> {
            if (!"true".equals(used)) finish();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() { back(); }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }
    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); hideBars(); }
    @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
