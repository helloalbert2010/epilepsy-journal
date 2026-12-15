package cn.epilepsycare.journal;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.pm.ApplicationInfo;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * App shell for the EpilepsyCare journal web app.
 *
 * All pages and static assets are served from assets/web/ through
 * WebViewAssetLoader on https://appassets.androidplatform.net/ (the one domain
 * the loader recognises, see WebViewAssetLoader.DEFAULT_DOMAIN), a secure context,
 * so the original recording (getUserMedia) and IndexedDB/localStorage logic
 * works unchanged. The app is fully offline: the three model-backed API routes
 * (/api/analyze, /api/chat, /api/media) are answered locally with the same
 * "not configured" 503 responses the web app produces without API keys.
 */
public class MainActivity extends AppCompatActivity {

    // Must be WebViewAssetLoader.DEFAULT_DOMAIN: the loader silently ignores any
    // other host, which makes the WebView fall through to a real DNS lookup
    // (net::ERR_NAME_NOT_RESOLVED).
    private static final String ASSETS_HOST = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String APP_URL = "https://" + ASSETS_HOST + "/";
    private static final int MIC_PERMISSION_REQUEST = 4201;
    private static final int FILE_CHOOSER_REQUEST = 4301;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);
        // Debug builds only: lets chrome://inspect (or adb + DevTools protocol)
        // read console errors and evaluate JS inside the WebView.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new AssetsPathHandler())
                .build();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String scheme = url.getScheme() == null ? "" : url.getScheme().toLowerCase(Locale.ROOT);
                if (ASSETS_HOST.equals(url.getHost())) {
                    return false; // the app's own origin
                }
                if ("blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)) {
                    return false;
                }
                // External links (http/https/mailto/tel) open in the browser;
                // the shell never navigates away.
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (ASSETS_HOST.equals(url.getHost())) {
                    String path = url.getPath();
                    if (path != null && path.startsWith("/api/")) {
                        return apiNotConfigured(request.getMethod());
                    }
                    WebResourceResponse response = assetLoader.shouldInterceptRequest(url);
                    if (response != null) return response;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                        runOnUiThread(() -> request.grant(request.getResources()));
                        return;
                    }
                }
                runOnUiThread(() -> request.deny());
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(intent, "选择图片"), FILE_CHOOSER_REQUEST);
                    return true;
                } catch (ActivityNotFoundException error) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(APP_URL);
        }
    }

    /**
     * Local answer for the three model-backed routes, matching the web app's
     * 503 response when no API key is configured. Media uploads are answered
     * as JSON so the page shows its regular error guidance.
     */
    private WebResourceResponse apiNotConfigured(String method) {
        String body = "{\"error\":\"此构建未接入模型服务，录音转写、图片描述与 AI 整理暂不可用。可继续使用文字记录与手动填写。\"}";
        return new WebResourceResponse("application/json", "utf-8", 503, "Service Unavailable",
                null, new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    /** Serves files from assets/web/ (prefixes the path, maps routes to .html). */
    private class AssetsPathHandler implements WebViewAssetLoader.PathHandler {

        @Override
        public WebResourceResponse handle(String path) {
            if (path == null) path = "";
            // Strip the leading slash the loader passes.
            String key = path.startsWith("/") ? path.substring(1) : path;
            if (key.isEmpty()) key = "index.html";
            if (key.contains("..")) {
                return notFound();
            }
            // The build output lives in next/ (AAPT drops directories starting
            // with "_"), but the bundler runtime falls back to "/_next/" for
            // lazily loaded chunks. Accept both spellings.
            if (key.startsWith("_next/")) key = key.substring(1);
            String last = key.substring(key.lastIndexOf('/') + 1);
            if (!last.contains(".")) key = key + ".html";
            try {
                InputStream stream = getAssets().open("web/" + key);
                return new WebResourceResponse(mimeFor(key), null, stream);
            } catch (IOException error) {
                return notFound();
            }
        }

        private WebResourceResponse notFound() {
            return new WebResourceResponse("text/plain", "utf-8",
                    new ByteArrayInputStream("Not found".getBytes(StandardCharsets.UTF_8)));
        }

        private String mimeFor(String path) {
            String lower = path.toLowerCase(Locale.ROOT);
            if (lower.endsWith(".html")) return "text/html";
            if (lower.endsWith(".js")) return "text/javascript";
            if (lower.endsWith(".css")) return "text/css";
            if (lower.endsWith(".json")) return "application/json";
            if (lower.endsWith(".txt")) return "text/plain";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
            if (lower.endsWith(".svg")) return "image/svg+xml";
            if (lower.endsWith(".ico")) return "image/x-icon";
            if (lower.endsWith(".woff2")) return "font/woff2";
            if (lower.endsWith(".woff")) return "font/woff";
            return "application/octet-stream";
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, @Nullable Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                List<Uri> uris = new ArrayList<>();
                if (data.getClipData() != null) {
                    for (int index = 0; index < data.getClipData().getItemCount(); index++) {
                        uris.add(data.getClipData().getItemAt(index).getUri());
                    }
                } else if (data.getData() != null) {
                    uris.add(data.getData());
                }
                if (!uris.isEmpty()) results = uris.toArray(new Uri[0]);
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onStart() {
        super.onStart();
        // getUserMedia in the WebView additionally needs the app-level permission.
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this, new String[]{Manifest.permission.RECORD_AUDIO}, MIC_PERMISSION_REQUEST);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions,
                                           @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        // Without the mic permission the app still works; recording is disabled
        // and the page shows its own guidance.
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
