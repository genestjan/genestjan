package com.genestjanramirez.mymtv;

import android.Manifest;
import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ServiceWorkerWebSettings;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.InputStream;

/**
 * The whole app: one full-screen WebView plus what a web page cannot do by itself.
 * Playback is never stopped because the car moves or the window loses focus (reversing camera,
 * split screen, pop-ups). Only onStop, when the app is really hidden, pauses it. Leaving while a
 * video plays shrinks it to picture-in-picture where the device can, so it stays on screen.
 * Audio focus is left entirely to the WebView.
 */
public class MainActivity extends Activity {
    private static final int BACKGROUND = Color.rgb(0x0b, 0x0b, 0x12);
    /** For app.js to start (alive), then to be usable (ready), catalogue download included. */
    private static final long ALIVE_LIMIT_MS = 6_000;
    private static final long READY_LIMIT_MS = 60_000;
    private static final int LOCATION_REQUEST = 1;
    private static final int MAX_TEXT = 200;
    private static final int FILE_REQUEST = 2;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable loadTimeout = this::useBundledSite;
    private final Runnable loadError = () -> {
        loadFailed = true;
        useBundledSite();
    };
    private final Runnable rebuild = this::rebuildWebView;
    private final MotionGate gate = new MotionGate();

    private FrameLayout root;
    private WebView web;
    private MediaSession session;
    private LocationManager locations;
    private AlertDialog locationDialog;
    private boolean pageReady;
    private boolean playing;
    private boolean resumeOnStart;
    /** The video paused while a call was ringing or active, so it should come back afterwards. */
    private boolean pausedByCall;
    private AudioManager audio;
    private boolean started;
    /** Off until the page asks: by default the GPS is never read. */
    private boolean watching;
    private long lastRendererLoss;
    /** Null where picture-in-picture is not available. */
    private Pip pip;
    private boolean inPip;
    private long pipLeftAt = -1_000;
    private boolean askingPermission;
    /** The location question came up while hidden; ask on return. */
    private boolean askLater;
    private boolean pageAlive;
    private boolean loadFailed;
    /** "car" or "phone", for the page. */
    private String kind;
    /** Only a phone or tablet is turned for full screen; a car or TV screen stays put. */
    private boolean turns;
    /** The page asked for full screen. */
    private boolean wide;
    /** Shared from another app, kept until the page can take it. */
    private String pendingShare;
    /** Counts shares, so a slow file read cannot replace a newer one. */
    private int shares;
    /** Waiting for the file picker; non-null while it is open. */
    private ValueCallback<Uri[]> fileCallback;
    private long openedAt = -1_000;

    // All methods are overridden: on Android 10 the last three have no default and would crash.
    private final LocationListener speedListener = new LocationListener() {
        @Override
        public void onLocationChanged(Location location) {
            if (!watching || !location.hasSpeed()) {
                return;
            }
            boolean before = gate.isMoving();
            long time = location.getElapsedRealtimeNanos() / 1_000_000;
            if (gate.update(location.getSpeed(), time) != before) {
                sendMotion();
            }
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onStatusChanged(String provider, int status, Bundle extras) {
        }

        @Override
        public void onProviderEnabled(String provider) {
        }

        /** Also called at once when Location is already switched off. */
        @Override
        public void onProviderDisabled(String provider) {
            say(R.string.location_missing);
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        setContentView(root);
        locations = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        kind = deviceKind();
        turns = "phone".equals(kind) && !isTv();
        // A recreated or recents-launched activity would deliver the same text again.
        if (state == null) {
            takeShare(getIntent());
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
            pip = new Pip(this, this::media);
        }
        createMediaSession();
        createWebView();
        root.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> {
            if (!inPip && (r - l != oldR - oldL || b - t != oldB - oldT)) {
                v.post(this::updatePip); // New shape: move the source rectangle.
            }
        });
    }

    private boolean isTv() {
        UiModeManager modes = (UiModeManager) getSystemService(Context.UI_MODE_SERVICE);
        return getPackageManager().hasSystemFeature(PackageManager.FEATURE_LEANBACK)
                || (modes != null
                        && modes.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION);
    }

    private String deviceKind() {
        UiModeManager modes = (UiModeManager) getSystemService(Context.UI_MODE_SERVICE);
        boolean car = DeviceKind.namesACar(Build.MANUFACTURER, Build.BRAND, Build.MODEL, Build.PRODUCT)
                || getPackageManager().hasSystemFeature(PackageManager.FEATURE_AUTOMOTIVE)
                || (modes != null && modes.getCurrentModeType() == Configuration.UI_MODE_TYPE_CAR);
        return car ? "car" : "phone";
    }

    // ---- Page ----

    private static void serveServiceWorker(AssetManager assets) {
        ServiceWorkerController controller = ServiceWorkerController.getInstance();
        ServiceWorkerWebSettings settings = controller.getServiceWorkerWebSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        controller.setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return BundledSite.respond(assets, request);
            }
        });
    }

    /** A device with no usable WebView gets a plain message instead of a crash. */
    private void createWebView() {
        root.removeAllViews();
        try {
            buildWebView();
        } catch (Exception | LinkageError e) {
            web = null;
            root.removeAllViews();
            TextView message = new TextView(this);
            message.setText(R.string.webview_missing);
            message.setTextColor(Color.WHITE);
            message.setTextSize(22);
            message.setGravity(Gravity.CENTER);
            message.setPadding(48, 48, 48, 48);
            root.addView(message);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void buildWebView() {
        serveServiceWorker(getApplicationContext().getAssets());
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setGeolocationEnabled(false);
        web.setWebChromeClient(new Chrome());
        web.setWebViewClient(new Client());
        web.addJavascriptInterface(new Host(web), "MyMTVHost");
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.requestFocus(); // D-pad and remote control on TV boxes.
        if (!started) {
            web.onPause();
        }
        loadSite();
    }

    /** After a renderer loss. While hidden, onStart does it, so nothing starts playing unseen. */
    private void rebuildWebView() {
        if (started && web == null) {
            createWebView();
        }
    }

    /** Try the live site first; fall back to the bundled copy if it does not come up. */
    private void loadSite() {
        BundledSite.active = false;
        loadFailed = false;
        forgetPage();
        main.removeCallbacks(loadTimeout);
        main.postDelayed(loadTimeout, ALIVE_LIMIT_MS);
        web.loadUrl(WebFiles.START_URL);
    }

    /** A new page is coming: nothing the old one reported still holds. */
    private void forgetPage() {
        pageReady = false;
        pageAlive = false;
        playing = false;
        setWide(false);
        setWatching(false);
        updateSession("", "");
    }

    private void useBundledSite() {
        main.removeCallbacks(loadTimeout);
        if (BundledSite.active || web == null || !started) {
            return; // Already on the bundled copy, or hidden: onStart takes it up again.
        }
        BundledSite.active = true;
        forgetPage();
        web.stopLoading();
        web.clearCache(false);
        web.loadUrl(WebFiles.START_URL);
    }

    private class Chrome extends WebChromeClient {
        /** For the page's file input. Every callback is answered exactly once. */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                FileChooserParams params) {
            if (view != web || fileCallback != null) {
                callback.onReceiveValue(null);
                return true;
            }
            // Phones label CSV files differently.
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"text/*", "text/csv",
                            "text/comma-separated-values", "application/csv",
                            "application/vnd.ms-excel", "application/octet-stream"});
            fileCallback = callback;
            updatePip(); // The picker must not send a playing video to the small window.
            try {
                startActivityForResult(intent, FILE_REQUEST);
            } catch (ActivityNotFoundException e) {
                answerFileChooser(null);
            }
            return true;
        }
    }

    private void answerFileChooser(Uri[] files) {
        if (fileCallback != null) {
            fileCallback.onReceiveValue(files);
            fileCallback = null;
            updatePip();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == FILE_REQUEST) {
            answerFileChooser(WebChromeClient.FileChooserParams.parseResult(result, data));
        }
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Frames (the YouTube player) are left alone; the screen itself stays on our pages.
            return request.isForMainFrame() && !WebFiles.isOurs(request.getUrl().toString());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return BundledSite.respond(getApplicationContext().getAssets(), request);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (view == web && request.isForMainFrame()) {
                main.post(loadError);
            }
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request,
                WebResourceResponse response) {
            if (view == web && request.isForMainFrame()) {
                main.post(loadError);
            }
        }

        /** Also a reload by the page itself, which forgetPage does not see. */
        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            if (view == web) {
                pageReady = false;
                setWide(false);
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (view == web) {
                sendMotion();
            }
        }

        @Override
        @TargetApi(Build.VERSION_CODES.O) // Only called from API 26.
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view != web) {
                return true;
            }
            main.removeCallbacks(loadTimeout);
            answerFileChooser(null);
            root.removeView(view);
            view.destroy();
            web = null;
            resumeOnStart |= playing;
            forgetPage();
            // Wait if it keeps dying, so a broken WebView cannot spin the head unit.
            long now = SystemClock.elapsedRealtime();
            long delay = now - lastRendererLoss < 30_000 ? 10_000 : 0;
            lastRendererLoss = now;
            main.postDelayed(rebuild, delay);
            return true;
        }
    }

    private void js(String script) {
        if (web != null) {
            web.evaluateJavascript(script, null);
        }
    }

    private void media(String command) {
        js("window.mymtvMedia && window.mymtvMedia('" + command + "')");
    }

    private void sendMotion() {
        js("window.mymtvMotion && window.mymtvMotion(" + gate.isMoving() + ")");
    }

    /**
     * window.MyMTVHost. Android also shows it to frames (YouTube), so the methods can do no harm:
     * they change what is shown about our own playback, switch the speed reading behind the
     * driving cover (still gated by the Android permission), turn the screen, or open a page on
     * one of a few sites. None returns anything private. Lengths are capped.
     */
    private class Host {
        private final WebView owner;

        Host(WebView owner) {
            this.owner = owner;
        }

        private void onPage(Runnable action) {
            main.post(() -> {
                if (owner == web) {
                    action.run();
                }
            });
        }

        @JavascriptInterface
        public void media(String title, String artist, boolean isPlaying) {
            String t = clip(title);
            String a = clip(artist);
            onPage(() -> {
                if (isPlaying) {
                    pausedByCall = false;
                } else if (playing && started) {
                    pausedByCall = audio.getMode() != AudioManager.MODE_NORMAL;
                }
                playing = isPlaying;
                if (isPlaying && !started) {
                    MainActivity.this.media("pause"); // Nothing plays while hidden.
                } else if (isPlaying) {
                    // A report still in flight from before onStop must not cancel the resume.
                    resumeOnStart = false;
                }
                updateSession(t, a);
            });
        }

        @JavascriptInterface
        public String kind() {
            return kind;
        }

        @JavascriptInterface
        public void alive() {
            onPage(() -> {
                if (!pageReady && !pageAlive) {
                    pageAlive = true;
                    main.removeCallbacks(loadTimeout);
                    main.postDelayed(loadTimeout, READY_LIMIT_MS);
                }
            });
        }

        @JavascriptInterface
        public void ready() {
            onPage(() -> {
                main.removeCallbacks(loadTimeout);
                pageReady = true;
                sendMotion();
                if (inPip) {
                    sendPip();
                }
                if (!started) {
                    MainActivity.this.media("pause");
                    resumeOnStart = true;
                } else if (resumeOnStart) {
                    MainActivity.this.media("play"); // Asked before the page could hear it.
                }
                deliverShare();
            });
        }

        @JavascriptInterface
        public void fullscreen(boolean on) {
            onPage(() -> setWide(on));
        }

        @JavascriptInterface
        public void open(String url) {
            onPage(() -> openOutside(url));
        }

        /** The phone's share menu with a line about the app. */
        @JavascriptInterface
        public void share(String text) {
            onPage(() -> shareOut(clip(text)));
        }

        @JavascriptInterface
        public void watchMotion(boolean on) {
            onPage(() -> {
                setWatching(on);
                sendMotion();
            });
        }
    }

    /** At most one a second, and never while hidden. */
    private void openOutside(String url) {
        long now = SystemClock.elapsedRealtime();
        if (!started || now - openedAt < 1_000 || !WebFiles.mayOpenOutside(url)) {
            return;
        }
        openedAt = now;
        // Intent filters match the scheme case-sensitively.
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url).normalizeScheme())
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            say(R.string.no_browser);
        }
    }

    private void shareOut(String text) {
        long now = SystemClock.elapsedRealtime();
        if (!started || now - openedAt < 1_000 || text.isEmpty()) {
            return;
        }
        openedAt = now;
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        try {
            // Without the flag the menu counts as leaving, and the video would shrink into the floating window.
            startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION));
        } catch (ActivityNotFoundException e) {
            say(R.string.no_browser);
        }
    }

    private static String clip(String text) {
        if (text == null) {
            return "";
        }
        return text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) : text;
    }

    // ---- Shared text ----

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeShare(intent);
        deliverShare();
    }

    /** Keeps the newest share; an intent without any leaves a waiting one alone. */
    private void takeShare(Intent intent) {
        if (intent == null
                || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return;
        }
        CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        Uri file = sharedFile(intent);
        if (file != null && Shared.fileFirst(intent.getType(), extra)) {
            pendingShare = null;
            readShare(file, ++shares);
            return;
        }
        String text = Shared.text(intent.getAction(), extra);
        if (text != null) {
            shares++;
            pendingShare = text;
        }
    }

    @SuppressWarnings("deprecation") // The typed getter needs API 33.
    private static Uri sharedFile(Intent intent) {
        Object stream = Intent.ACTION_SEND.equals(intent.getAction())
                ? intent.getParcelableExtra(Intent.EXTRA_STREAM) : null;
        return stream instanceof Uri && Shared.mayRead(((Uri) stream).getScheme())
                ? (Uri) stream : null;
    }

    /** Off the UI thread: another app's provider can be slow. */
    private void readShare(Uri file, int number) {
        new Thread(() -> {
            String text;
            try (InputStream in = getContentResolver().openInputStream(file)) {
                text = in == null ? null : Shared.read(in);
            } catch (Exception e) {
                return; // Whatever another app's provider throws: nothing to pass on.
            }
            main.post(() -> {
                if (number == shares && text != null) {
                    pendingShare = text;
                    deliverShare();
                }
            });
        }).start();
    }

    /** Once only: cleared before it is sent, so a reloaded page does not get it again. */
    private void deliverShare() {
        if (pendingShare != null && pageReady && started && web != null) {
            String script = Shared.script(JSONObject.quote(pendingShare));
            pendingShare = null;
            js(script);
        }
    }

    // ---- Full screen ----

    private void setWide(boolean on) {
        wide = on;
        applyOrientation();
    }

    /** The small window is left alone; leaving it applies what was asked meanwhile. */
    private void applyOrientation() {
        if (turns && !inPip && !isInPictureInPictureMode()) {
            setRequestedOrientation(wide ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
    }

    // ---- Steering wheel and media keys ----

    private void createMediaSession() {
        session = new MediaSession(this, "MyMTV");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            setLegacySessionFlags(); // Implied from API 26.
        }
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                media("play");
            }

            @Override
            public void onPause() {
                media("pause");
            }

            @Override
            public void onStop() {
                media("pause");
            }

            @Override
            public void onSkipToNext() {
                media("next");
            }

            @Override
            public void onSkipToPrevious() {
                media("prev");
            }
        });
        updateSession("", "");
    }

    @SuppressWarnings("deprecation")
    private void setLegacySessionFlags() {
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS
                | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
    }

    private void updateSession(String title, String artist) {
        if (playing) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(actions)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f)
                .build());
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .build());
        updatePip();
    }

    // ---- Picture-in-picture ----

    private void updatePip() {
        if (pip != null) {
            pip.update(playing, playing && !askingPermission && fileCallback == null, web);
        }
    }

    private void sendPip() {
        js("window.mymtvPip && window.mymtvPip(" + inPip + ")");
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        // From API 31 setAutoEnterEnabled does this.
        if (pip != null && Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                && playing && !askingPermission && fileCallback == null) {
            pip.enter(playing, web);
        }
    }

    @Override
    @TargetApi(Build.VERSION_CODES.O)
    public void onPictureInPictureModeChanged(boolean isInPip, Configuration config) {
        super.onPictureInPictureModeChanged(isInPip, config);
        inPip = isInPip;
        if (!isInPip) {
            pipLeftAt = SystemClock.elapsedRealtime();
            applyOrientation();
        }
        sendPip();
    }

    /** True in onStop when the user dismissed the small window, not merely switched the screen off. */
    private boolean pipWasClosed() {
        boolean fromPip = inPip || isInPictureInPictureMode()
                || SystemClock.elapsedRealtime() - pipLeftAt < 500;
        PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return fromPip && power.isInteractive();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        String command;
        switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_MEDIA_NEXT: command = "next"; break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: command = "prev"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY: command = "play"; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_STOP: command = "pause"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_HEADSETHOOK: command = playing ? "pause" : "play"; break;
            default: return super.dispatchKeyEvent(event);
        }
        // Consume both halves so the key does not also reach the media session.
        if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
            media(command);
        }
        return true;
    }

    // ---- Driving cover (opt-in) ----

    private boolean mayUseGps() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void setWatching(boolean on) {
        watching = on;
        if (!on) {
            askLater = false;
            stopGps();
            gate.reset();
            if (locationDialog != null) {
                locationDialog.dismiss();
                locationDialog = null;
            }
        } else if (mayUseGps()) {
            if (started) {
                startGps();
            }
        } else {
            askForLocation();
        }
    }

    /** Asked every time the page wants sound only and the precise permission is missing. */
    private void askForLocation() {
        askLater = !started;
        if (askLater || locationDialog != null || askingPermission) {
            return;
        }
        locationDialog = new AlertDialog.Builder(this)
                .setTitle(R.string.location_title)
                .setMessage(R.string.location_reason)
                .setPositiveButton(R.string.location_continue, (dialog, which) -> {
                    askingPermission = true; // The system prompt must not trigger PiP.
                    updatePip();
                    requestPermissions(new String[] {
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_REQUEST);
                })
                .setNegativeButton(R.string.location_not_now,
                        (dialog, which) -> say(R.string.location_missing))
                .setOnCancelListener(dialog -> say(R.string.location_missing))
                .setOnDismissListener(dialog -> locationDialog = null)
                .show();
    }

    private void say(int message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request == LOCATION_REQUEST) {
            askingPermission = false;
            updatePip();
            if (watching && !mayUseGps()) {
                say(R.string.location_missing);
            } else if (watching && started) {
                startGps();
            }
        }
    }

    @SuppressLint("MissingPermission") // Checked by mayUseGps().
    private void startGps() {
        if (locations == null
                || !locations.getAllProviders().contains(LocationManager.GPS_PROVIDER)) {
            say(R.string.location_missing);
        } else if (mayUseGps()) {
            locations.removeUpdates(speedListener);
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1_000, 0f,
                    speedListener, Looper.getMainLooper());
        }
    }

    private void stopGps() {
        if (locations != null) {
            locations.removeUpdates(speedListener);
        }
    }

    // ---- Lifecycle ----

    @Override
    protected void onStart() {
        super.onStart();
        started = true;
        session.setActive(true);
        if (web == null) {
            main.removeCallbacks(rebuild);
            createWebView();
        } else {
            web.onResume();
            if (!pageReady && !BundledSite.active) {
                // The load limit does not run while hidden.
                main.removeCallbacks(loadTimeout);
                main.postDelayed(loadTimeout,
                        loadFailed ? 0 : pageAlive ? READY_LIMIT_MS : ALIVE_LIMIT_MS);
            }
            if (resumeOnStart) {
                media("play"); // The flag clears when the page reports that it is playing.
            }
        }
        if (watching) {
            gate.expire(SystemClock.elapsedRealtime());
            sendMotion();
            if (mayUseGps()) {
                startGps();
            } else if (askLater) {
                askForLocation();
            } else if (locationDialog == null) {
                say(R.string.location_missing);
            }
        }
        deliverShare();
    }

    @Override
    protected void onStop() {
        started = false;
        stopGps();
        // Sticky: hidden again before the page reported "playing" must not lose it.
        // Closing the small window means "stop", so that one does not come back by itself.
        resumeOnStart = !pipWasClosed() && (resumeOnStart || playing || pausedByCall);
        pausedByCall = false;
        if (web != null) {
            // onPause alone does not reliably silence the YouTube frame.
            media("pause");
            web.onPause();
        }
        session.setActive(false);
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        stopGps();
        session.release();
        if (pip != null) {
            pip.release();
            pip = null;
        }
        answerFileChooser(null);
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            goImmersive();
        }
    }

    @SuppressWarnings("deprecation") // The replacement needs API 30; minSdk is 28.
    private void goImmersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    @SuppressWarnings("deprecation") // targetSdk 29: this is the Back callback that runs.
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        // A page that never came up must not trap the user.
        if (web == null || !pageReady) {
            leave();
            return;
        }
        web.evaluateJavascript("window.mymtvBack && window.mymtvBack()", result -> {
            if (!"true".equals(result)) {
                leave();
            }
        });
    }

    /** Back at the top level: keep a playing video on screen in the small window if we can. */
    private void leave() {
        if (pip != null && playing && pip.enter(playing, web)) {
            return;
        }
        // No small window here: step aside like Home does, so coming back carries on.
        if (playing && moveTaskToBack(true)) {
            return;
        }
        finish();
    }
}
