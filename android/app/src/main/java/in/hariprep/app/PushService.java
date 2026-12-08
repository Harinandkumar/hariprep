package in.hariprep.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.webkit.WebView;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class PushService extends FirebaseMessagingService {
  /** Gives the logged-in web session our FCM token. No-op when Firebase is not configured in this build. */
  static void registerIfLoggedIn(WebView v) {
    try {
      if (FirebaseApp.getApps(v.getContext()).isEmpty()) return;
      FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> {
        if (t == null || t.isEmpty()) return;
        String js = "(async()=>{try{const c=await fetch('/api/push/csrf',{credentials:'include'});if(!c.ok)return;const j=await c.json();"
          + "await fetch('/api/push/register',{method:'POST',credentials:'include',headers:{'content-type':'application/json','x-csrf-token':j.csrf},body:JSON.stringify({token:'" + t.replaceAll("[^A-Za-z0-9:_\\-]", "") + "'})})}catch(e){}})()";
        v.post(() -> v.evaluateJavascript(js, null));
      });
    } catch (Throwable e) { }
  }

  @Override public void onMessageReceived(RemoteMessage m) {
    Map<String, String> d = m.getData();
    String title = d.containsKey("title") ? d.get("title") : "HariPrep";
    String body = d.containsKey("body") ? d.get("body") : "";
    Intent i = new Intent(this, MainActivity.class);
    i.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    i.putExtra("path", d.get("path"));
    PendingIntent pi = PendingIntent.getActivity(this, (int) System.currentTimeMillis(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "replies") : new Notification.Builder(this);
    nb.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle(title).setContentText(body)
      .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(pi).setAutoCancel(true);
    getSystemService(NotificationManager.class).notify((int) (System.currentTimeMillis() % 100000), nb.build());
  }
}
