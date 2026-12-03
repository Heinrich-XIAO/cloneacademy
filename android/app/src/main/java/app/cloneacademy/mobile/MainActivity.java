package app.cloneacademy.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewAssetLoader;

/**
 * The whole Android app: a window onto the React UI in the APK's assets.
 *
 * There is no UI here on purpose. The page is the product; this class only
 * supplies what a browser tab cannot: an icon, a session that outlives the
 * tab, system-bar/keyboard inset handling, fullscreen video, a back button
 * that respects in-page overlays and history, and the bridge that lets the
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
    private static final String BACKGROUND = "#ffffff";

    private WebViewAssetLoader assets;
    private NativeBridge bridge;
    private FrameLayout root;
    private FrameLayout contentFrame;
    private WebView web;

    // The sign-in overlay. Only one exists at a time; loginId is the pending
    // openLogin call it will settle.
    private WebView login;
    private String loginId;

    // Fullscreen video custom view hosted by WebChromeClient.
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private int savedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;

    private int statusBarColor = Color.parseColor(BACKGROUND);
    private boolean lightStatusIcons = true;

    private OnBackInvokedCallback backCallback;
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
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        // Media plays without a tap, as the page's own player expects.
        s.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        bridge = new NativeBridge(this, web);
        web.addJavascriptInterface(bridge, BRIDGE_NAME);

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    hideCustomView();
                }
                customView = view;
                customViewCallback = callback;
                savedOrientation = getRequestedOrientation();
                view.setBackgroundColor(Color.BLACK);
                root.setPadding(0, 0, 0, 0);
                contentFrame.setPadding(0, 0, 0, 0);
                root.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                setFullscreenBars(true);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }

            @Override
            public void onHideCustomView() {
                hideCustomView();
            }
        });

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

        // Two-layer inset wrapper: `root` holds bottom (nav bar + IME) padding on white,
        // while `contentFrame` holds top/side (status bar + cutout) padding colored to match
        // the active header (white or navy on /learn/* pages).
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(BACKGROUND));

        contentFrame = new FrameLayout(this);
        contentFrame.setBackgroundColor(statusBarColor);
        contentFrame.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        root.addView(contentFrame, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (customView != null) {
                root.setPadding(0, 0, 0, 0);
                contentFrame.setPadding(0, 0, 0, 0);
                return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                        ? WindowInsets.CONSUMED : insets;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime());
                root.setPadding(0, 0, 0, bars.bottom);
                contentFrame.setPadding(bars.left, bars.top, bars.right, 0);
                return WindowInsets.CONSUMED;
            }
            @SuppressWarnings("deprecation")
            int left = insets.getSystemWindowInsetLeft();
            @SuppressWarnings("deprecation")
            int top = insets.getSystemWindowInsetTop();
            @SuppressWarnings("deprecation")
            int right = insets.getSystemWindowInsetRight();
            @SuppressWarnings("deprecation")
            int bottom = insets.getSystemWindowInsetBottom();
            root.setPadding(0, 0, 0, bottom);
            contentFrame.setPadding(left, top, right, 0);
            @SuppressWarnings("deprecation")
            WindowInsets consumed = insets.consumeSystemWindowInsets();
            return consumed;
        });
        setContentView(root);
        applySystemBars();
        root.requestApplyInsets();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            backCallback = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }

        web.loadUrl(APP_URL);
    }

    /** Matches the top status bar and its icons to the current page header. */
    void setStatusBarAppearance(String colorHex, boolean lightIcons) {
        if (isDestroyed()) {
            return;
        }
        statusBarColor = Color.parseColor(colorHex);
        lightStatusIcons = lightIcons;
        if (login == null) {
            contentFrame.setBackgroundColor(statusBarColor);
            if (customView == null) {
                applySystemBars();
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void applySystemBars() {
        int activeTopColor = login != null ? Color.parseColor(BACKGROUND) : statusBarColor;
        boolean activeLightStatus = login != null || lightStatusIcons;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            getWindow().setStatusBarColor(activeTopColor);
            getWindow().setNavigationBarColor(Color.parseColor(BACKGROUND));
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                int value = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                        | (activeLightStatus ? WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS : 0);
                controller.setSystemBarsAppearance(value, mask);
            }
        } else {
            int flags = 0;
            if (activeLightStatus) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    /** Hides system bars during fullscreen video playback and restores them on exit. */
    private void setFullscreenBars(boolean fullscreen) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) {
                return;
            }
            if (fullscreen) {
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            } else {
                controller.show(WindowInsets.Type.systemBars());
                applySystemBars();
            }
        } else if (fullscreen) {
            @SuppressWarnings("deprecation")
            int flags = View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            @SuppressWarnings("deprecation")
            View decor = getWindow().getDecorView();
            decor.setSystemUiVisibility(flags);
        } else {
            applySystemBars();
        }
    }

    private void hideCustomView() {
        if (customView == null) {
            return;
        }
        View view = customView;
        WebChromeClient.CustomViewCallback cb = customViewCallback;
        customView = null;
        customViewCallback = null;
        root.removeView(view);
        if (cb != null) {
            cb.onCustomViewHidden();
        }
        setRequestedOrientation(savedOrientation);
        savedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        setFullscreenBars(false);
        root.requestApplyInsets();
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
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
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
        contentFrame.setBackgroundColor(Color.parseColor(BACKGROUND));
        applySystemBars();
        contentFrame.addView(v, new FrameLayout.LayoutParams(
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
        contentFrame.removeView(done);
        contentFrame.setBackgroundColor(statusBarColor);
        applySystemBars();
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

    private void handleBack() {
        if (customView != null) {
            hideCustomView();
            return;
        }
        if (login != null) {
            if (login.canGoBack()) {
                login.goBack();
            } else {
                closeLogin(false);
            }
            return;
        }
        web.evaluateJavascript(
                "Boolean(window.__cloneacademyBack && window.__cloneacademyBack())",
                result -> {
                    if (isDestroyed()) {
                        return;
                    }
                    if ("true".equals(result)) {
                        return;
                    }
                    if (web.canGoBack()) {
                        web.goBack();
                    } else {
                        moveTaskToBack(true);
                    }
                });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && customView != null) {
            setFullscreenBars(true);
        }
    }

    @Override
    protected void onPause() {
        web.onPause();
        if (login != null) {
            login.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (login != null) {
            login.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backCallback = null;
        }
        if (customView != null) {
            hideCustomView();
        }
        if (login != null) {
            login.destroy();
            login = null;
        }
        bridge.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
