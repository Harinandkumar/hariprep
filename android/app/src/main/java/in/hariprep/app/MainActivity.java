package in.hariprep.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import android.widget.ProgressBar;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
  static final String HOST = "hariprep.onrender.com";
  static final String HOME = "https://" + HOST + "/";
  WebView web;
  ProgressBar bar;
  ValueCallback<Uri[]> chooser;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel c = new NotificationChannel("replies", "Replies and updates", NotificationManager.IMPORTANCE_HIGH);
      getSystemService(NotificationManager.class).createNotificationChannel(c);
    }
    if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
    FrameLayout root = new FrameLayout(this);
    web = new WebView(this);
    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    bar.setMax(100);
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    root.addView(bar, new FrameLayout.LayoutParams(-1, 8));
    setContentView(root);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setMediaPlaybackRequiresUserGesture(true);
    s.setUserAgentString(s.getUserAgentString() + " HariPrepApp/1.0");
    CookieManager cm = CookieManager.getInstance();
    cm.setAcceptCookie(true);
    cm.setAcceptThirdPartyCookies(web, false);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (HOST.equals(u.getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
        return true;
      }
      @Override public void onPageStarted(WebView v, String url, Bitmap f) { bar.setVisibility(View.VISIBLE); }
      @Override public void onPageFinished(WebView v, String url) {
        bar.setVisibility(View.GONE);
        CookieManager.getInstance().flush();
        PushService.registerIfLoggedIn(v);
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadData("<html><body style='font-family:sans-serif;text-align:center;padding:40px'><h2>No connection</h2><p>Check your internet and pull back to try again.</p><a href='" + HOME + "'>Retry</a></body></html>", "text/html", "utf-8");
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onProgressChanged(WebView v, int p) { bar.setProgress(p); }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (chooser != null) chooser.onReceiveValue(null);
        chooser = cb;
        try { startActivityForResult(p.createIntent(), 77); } catch (Exception e) { chooser = null; return false; }
        return true;
      }
    });
    web.setDownloadListener((url, ua, cd, mime, len) -> {
      try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) {}
    });
    if (b != null) web.restoreState(b); else web.loadUrl(target(getIntent()));
  }

  String target(Intent i) {
    String p = i == null ? null : i.getStringExtra("path");
    if (p != null && p.startsWith("/") && !p.startsWith("//")) return "https://" + HOST + p;
    return HOME;
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); web.loadUrl(target(i)); }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onActivityResult(int rq, int rs, Intent d) {
    if (rq == 77 && chooser != null) { chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(rs, d)); chooser = null; }
    else super.onActivityResult(rq, rs, d);
  }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
