package app.cloneacademy.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewAssetLoader;

/**
 * The whole Android app: a window onto the React UI in the APK's assets.
 *
 * There is no UI here on purpose. The page is the product; this class only
 * supplies what a browser tab cannot: an icon, a session that outlives the
 * tab, a back button that stays inside the app, and the bridge that lets the
 * page reach khanacademy.org without CORS. If something looks wrong, the fix
 * belongs in the page.
 *
 * The page is served by WebViewAssetLoader rather than from a file:// URL:
 * a file:// page is an opaque origin that cannot hold cookies reliably, and a
 * local HTTP server would be a port any app on the phone could reach.
 * appassets.androidplatform.net is an https host that only this WebView
 * resolves, so the page gets a normal origin with no network listener.
 */
public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String APP_URL = "https://" + APP_HOST + "/assets/renderer/index.html";
    private static final String LOGIN_URL = NativeBridge.KHAN_ORIGIN + "/login";
    private static final String BRIDGE_NAME = "CloneAcademyNative";
    private static final String BACKGROUND = "#0f1115";

    private WebViewAssetLoader assets;
    private NativeBridge bridge;
    private FrameLayout root;
    private WebView web;

    // The sign-in overlay. Only one exists at a time; loginId is the pending
    // openLogin call it will settle.
    private WebView login;
    private String loginId;

    private boolean errorShown;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor(BACKGROUND));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // Media plays without a tap, as the page's own player expects.
        s.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        bridge = new NativeBridge(this, web);
        web.addJavascriptInterface(bridge, BRIDGE_NAME);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return assets.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                if (APP_HOST.equals(url.getHost())) {
                    return false;
                }
                // A link to any other site leaves the app: the page is ours,
                // the browser is theirs.
                openInBrowser(url);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                // A failed image or script inside the page is the page's own
                // problem to show. Only a failed load of the page itself is a
                // reason to stop the user with a dialog.
                if (req.isForMainFrame()) {
                    showLoadError();
                }
            }
        });

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(BACKGROUND));
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        web.loadUrl(APP_URL);
    }

    /**
     * Opens Khan Academy's sign-in page over the app, then reports back. Runs
     * on the UI thread (NativeBridge.openLogin posts here).
     *
     * The overlay is a second WebView, not a navigation in the main one. That
     * keeps the app's state under the sign-in page, and it lets Google, Apple
     * and similar providers redirect inside the overlay without touching the
     * page underneath.
     */
    void showLogin(String id) {
        // One overlay at a time. The earlier caller is settled "false" rather
        // than left waiting forever on a reply that will never come.
        if (login != null) {
            closeLogin(false);
        }
        loginId = id;

        WebView v = new WebView(this);
        v.setBackgroundColor(Color.parseColor(BACKGROUND));
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // The browser user agent, not the embedded-webview one: Google
        // sign-in refuses the latter.
        s.setUserAgentString(NativeBridge.browserUserAgent(this));
        CookieManager.getInstance().setAcceptThirdPartyCookies(v, true);

        v.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                String scheme = url.getScheme();
                // Every web link stays in the overlay, including the trip to
                // Google or Apple and back. Only non-web schemes leave.
                if ("https".equals(scheme) || "http".equals(scheme)) {
                    return false;
                }
                openInBrowser(url);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                checkLogin(view, url);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                // Single-page navigations (history.pushState) never fire
                // onPageFinished, so the sign-in finish is also caught here.
                checkLogin(view, url);
            }
        });

        login = v;
        root.addView(v, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        v.loadUrl(LOGIN_URL);
    }

    /** Signed in once the page is back on khanacademy.org outside /login and /signup. */
    private void checkLogin(WebView view, String url) {
        if (view != login || url == null) {
            return;
        }
        Uri u = Uri.parse(url);
        if (!"https".equals(u.getScheme()) || !"www.khanacademy.org".equals(u.getHost())) {
            return;
        }
        String path = u.getPath() == null ? "" : u.getPath();
        if (path.startsWith("/login") || path.startsWith("/signup")) {
            return;
        }
        closeLogin(true);
    }

    /**
     * Removes the overlay and settles the pending openLogin with "true" (signed
     * in) or "false" (cancelled). The WebView is destroyed on the next loop
     * turn: it may be the one whose callback called us, and destroying a
     * WebView from inside its own callback is not safe.
     */
    private void closeLogin(boolean signedIn) {
        if (login == null) {
            return;
        }
        WebView done = login;
        String id = loginId;
        login = null;
        loginId = null;
        root.removeView(done);
        new Handler(Looper.getMainLooper()).post(done::destroy);
        bridge.settle(id, true, signedIn ? "true" : "false");
    }

    private void openInBrowser(Uri url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException ignored) {
            // No app can open this link, so there is nothing to show.
        }
    }

    private void showLoadError() {
        if (errorShown) {
            return;
        }
        errorShown = true;
        new AlertDialog.Builder(this)
                .setTitle(R.string.app_name)
                .setMessage(R.string.error_message)
                .setPositiveButton(R.string.error_retry, (d, w) -> web.reload())
                .setNegativeButton(R.string.error_close, (d, w) -> finish())
                .setOnDismissListener(d -> errorShown = false)
                .show();
    }

    @Override
    public void onBackPressed() {
        // Back closes the sign-in overlay first, as a cancel, before it moves
        // through the page's history.
        if (login != null) {
            closeLogin(false);
        } else if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (login != null) {
            login.destroy();
            login = null;
        }
        bridge.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
