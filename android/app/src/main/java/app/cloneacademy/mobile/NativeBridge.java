package app.cloneacademy.mobile;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebStorage;
import android.webkit.WebSettings;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The only door from the page to the network, the cookie store and the OS.
 *
 * The page is served from appassets.androidplatform.net, so a fetch() to
 * khanacademy.org would be cross-origin and CORS would block it. Instead the
 * React side posts each request here. HttpURLConnection has no CORS rules, and
 * the reply comes back through settle(). Cookies stay in Android's
 * CookieManager, the same store the login overlay writes to, so a session
 * survives restarts without the app keeping a token of its own.
 *
 * Every method here is called on the page's JavaScript thread or on the
 * background pool, never the UI thread. Anything that touches a view goes
 * through the activity's UI thread.
 *
 * The contract below is what the TypeScript side is written against. Do not
 * change a signature without changing both sides.
 */
final class NativeBridge {
    /** The one origin the page may reach. Anything else is refused. */
    static final String KHAN_ORIGIN = "https://www.khanacademy.org";

    private static final int CONNECT_TIMEOUT_MS = 30_000;
    private static final int READ_TIMEOUT_MS = 60_000;

    private final MainActivity activity;
    private final WebView web;
    private final String userAgent;
    private final ExecutorService io = Executors.newCachedThreadPool();

    NativeBridge(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        this.userAgent = browserUserAgent(activity);
    }

    /**
     * The WebView's own user agent, minus the markers that say "embedded
     * webview". Google sign-in refuses an embedded webview, and a plain
     * Chrome-like agent is what it accepts. Used for the HTTP requests here
     * and for the login overlay.
     */
    static String browserUserAgent(Context context) {
        return WebSettings.getDefaultUserAgent(context)
                .replace("; wv", "")
                .replace("Version/4.0 ", "");
    }

    /**
     * Runs one HTTP POST to khanacademy.org and settles with {status, text}.
     * The method is fixed to POST; the caller supplies the headers and body.
     */
    @JavascriptInterface
    public void request(String id, String url, String headersJson, String body) {
        if (url == null || !url.startsWith(KHAN_ORIGIN + "/")) {
            settle(id, false, "blocked");
            return;
        }
        io.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestProperty("User-Agent", userAgent);

                JSONObject headers = new JSONObject(headersJson == null ? "{}" : headersJson);
                Iterator<String> keys = headers.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    conn.setRequestProperty(key, headers.getString(key));
                }

                // HttpURLConnection does not share the WebView cookie jar on
                // its own, so the session cookies are attached by hand.
                String cookie = CookieManager.getInstance().getCookie(url);
                if (cookie != null) {
                    conn.setRequestProperty("Cookie", cookie);
                }

                byte[] payload = (body == null ? "" : body).getBytes(StandardCharsets.UTF_8);
                try (OutputStream out = conn.getOutputStream()) {
                    out.write(payload);
                }

                int code = conn.getResponseCode();
                // Store every Set-Cookie before reading the body, so a
                // refreshed session survives even if the body read fails.
                for (Map.Entry<String, List<String>> h : conn.getHeaderFields().entrySet()) {
                    if ("Set-Cookie".equalsIgnoreCase(h.getKey()) && h.getValue() != null) {
                        for (String value : h.getValue()) {
                            CookieManager.getInstance().setCookie(url, value);
                        }
                    }
                }
                CookieManager.getInstance().flush();

                // 4xx and 5xx bodies are on the error stream; getInputStream
                // would throw for them. The page reads the status itself.
                String text = read(code >= 400 ? conn.getErrorStream() : conn.getInputStream());
                settle(id, true, new JSONObject().put("status", code).put("text", text).toString());
            } catch (Exception e) {
                settle(id, false, e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    /** One cookie's value from the Khan Academy jar, or "" when it is not set. */
    @JavascriptInterface
    public String getCookie(String name) {
        String all = CookieManager.getInstance().getCookie(KHAN_ORIGIN);
        if (all == null) {
            return "";
        }
        // The jar comes back as "a=b; c=d". Split on ';' and match the name
        // exactly, so "sid" never matches "sid2".
        for (String part : all.split(";")) {
            String p = part.trim();
            int eq = p.indexOf('=');
            if (eq > 0 && p.substring(0, eq).equals(name)) {
                return p.substring(eq + 1);
            }
        }
        return "";
    }

    /**
     * Writes a cookie for the whole khanacademy.org site. Domain, Path and
     * Secure are fixed here, so the page can only write the one cookie shape
     * that getCookie and request() read back.
     */
    @JavascriptInterface
    public void setCookie(String name, String value, String maxAgeSeconds) {
        CookieManager cookies = CookieManager.getInstance();
        cookies.setCookie(KHAN_ORIGIN, name + "=" + value
                + "; Domain=.khanacademy.org; Path=/; Secure; Max-Age=" + maxAgeSeconds);
        cookies.flush();
    }

    /**
     * Shows the Khan Academy sign-in page over the app. The overlay closes
     * itself once the page leaves /login and /signup, and settles "true".
     * Back or a dismissed overlay settles "false".
     */
    @JavascriptInterface
    public void openLogin(String id) {
        activity.runOnUiThread(() -> activity.showLogin(id));
    }

    /**
     * Clears every cookie and every DOM-storage entry. Settles only after the
     * cookie removal has finished, so the page never reads a half-cleared jar.
     */
    @JavascriptInterface
    public void logout(String id) {
        CookieManager cookies = CookieManager.getInstance();
        cookies.removeAllCookies(removed -> {
            WebStorage.getInstance().deleteAllData();
            cookies.flush();
            settle(id, true, "");
        });
    }

    /**
     * Hands an http(s) link to the system browser. Other schemes are refused
     * here, so the page cannot open an intent:// or file:// URL through this.
     */
    @JavascriptInterface
    public void openExternal(String url) {
        Uri uri = url == null ? null : Uri.parse(url);
        String scheme = uri == null || uri.getScheme() == null
                ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme) && !"http".equals(scheme)) {
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (ActivityNotFoundException ignored) {
                // No browser installed: the link simply does nothing.
            }
        });
    }

    /**
     * Updates the status bar background color and icon contrast to match the
     * active page header (light white vs dark navy on /learn/* pages).
     */
    @JavascriptInterface
    public void setSystemBars(String statusColorHex, boolean lightStatusIcons) {
        if (statusColorHex == null || !statusColorHex.matches("^#[0-9a-fA-F]{6}$")) {
            return;
        }
        activity.runOnUiThread(() -> activity.setStatusBarAppearance(statusColorHex, lightStatusIcons));
    }

    /** Stops the background pool. Called when the activity is destroyed. */
    void shutdown() {
        io.shutdownNow();
    }

    /**
     * Sends a reply to the page's pending call. Always posted to the UI thread
     * because evaluateJavascript must run there. If the activity is already
     * gone, the reply is dropped: there is no page left to receive it.
     */
    void settle(String id, boolean ok, String payload) {
        activity.runOnUiThread(() -> {
            if (activity.isDestroyed()) {
                return;
            }
            web.evaluateJavascript(
                    "window.__cloneacademyNative&&window.__cloneacademyNative.settle("
                            + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(payload) + ")",
                    null);
        });
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) {
            return "";
        }
        try (InputStream src = in) {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = src.read(chunk)) != -1) {
                buf.write(chunk, 0, n);
            }
            return new String(buf.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
