package com.butcepro.app

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.util.Base64
import android.view.View
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.WebViewListener
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.lang.ref.WeakReference
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

object ButceProBridgeHolder {
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var webViewRef: WeakReference<WebView>? = null

    @Volatile
    private var activityRef: WeakReference<Activity>? = null

    @Volatile
    private var topInsetDp: Float = 0f

    @Volatile
    private var bottomInsetDp: Float = 0f

    @Volatile
    private var leftInsetDp: Float = 0f

    @Volatile
    private var rightInsetDp: Float = 0f

    @Volatile
    private var imeHeightDp: Float = 0f

    fun setActivity(activity: Activity?) {
        activityRef = if (activity != null) WeakReference(activity) else null
    }

    fun setWebView(webView: WebView?) {
        webViewRef = if (webView != null) WeakReference(webView) else null
    }

    fun getWebView(): WebView? = webViewRef?.get()

    fun isReady(): Boolean {
        val act = activityRef?.get()
        if (act != null && (act.isFinishing || act.isDestroyed)) return false
        val wv = webViewRef?.get() ?: return false
        return wv.isAttachedToWindow
    }

    fun clear() {
        webViewRef?.clear()
        webViewRef = null
        activityRef?.clear()
        activityRef = null
    }

    fun clearIfMatches(activity: Activity) {
        val current = activityRef?.get()
        if (current == null || current === activity) {
            clear()
        }
    }

    private fun resolveActivity(webView: WebView): Activity? {
        activityRef?.get()?.let { return it }
        var ctx: Context? = webView.context
        while (ctx is ContextWrapper) {
            if (ctx is Activity) return ctx
            ctx = ctx.baseContext
        }
        return ctx as? Activity
    }

    fun updateInsets(
        topDp: Float,
        bottomDp: Float,
        leftDp: Float,
        rightDp: Float,
        imeDp: Float = 0f
    ) {
        topInsetDp = topDp.coerceAtLeast(0f)
        bottomInsetDp = bottomDp.coerceAtLeast(0f)
        leftInsetDp = leftDp.coerceAtLeast(0f)
        rightInsetDp = rightDp.coerceAtLeast(0f)
        imeHeightDp = imeDp.coerceAtLeast(0f)
    }

    fun applyInsetsToWebView() {
        val script = String.format(
            Locale.US,
            "(function(){var s=document.documentElement&&document.documentElement.style;if(!s)return;" +
                "s.setProperty('--safe-area-inset-top','%.1fpx');" +
                "s.setProperty('--safe-area-inset-bottom','%.1fpx');" +
                "s.setProperty('--safe-area-inset-left','%.1fpx');" +
                "s.setProperty('--safe-area-inset-right','%.1fpx');" +
                "s.setProperty('--bp-ime-height','%.1fpx');})();",
            topInsetDp,
            bottomInsetDp,
            leftInsetDp,
            rightInsetDp,
            imeHeightDp
        )
        mainHandler.post {
            try {
                val wv = webViewRef?.get() ?: return@post
                val act = resolveActivity(wv)
                if (act != null && (act.isFinishing || act.isDestroyed)) return@post
                if (!wv.isAttachedToWindow) return@post
                wv.evaluateJavascript(script, null)
            } catch (_: Throwable) {
                // Ignore WebView detach/destroy races during lifecycle transitions.
            }
        }
    }

    fun evaluateJavascript(script: String, onResult: ((String?) -> Unit)? = null) {
        mainHandler.post {
            try {
                val wv = webViewRef?.get()
                val act = if (wv != null) resolveActivity(wv) else activityRef?.get()
                if (wv == null || !wv.isAttachedToWindow || (act != null && (act.isFinishing || act.isDestroyed))) {
                    onResult?.invoke(null)
                    return@post
                }
                wv.evaluateJavascript(script) { value ->
                    onResult?.invoke(value)
                }
            } catch (_: Throwable) {
                onResult?.invoke(null)
            }
        }
    }
}

class MainActivity : BridgeActivity() {

    private val shareExecutor: ExecutorService = Executors.newSingleThreadExecutor()

    companion object {
        const val EXTRA_OPEN_QUICK15 = "com.butcepro.app.OPEN_QUICK15"
        const val ACTION_QUICK15 = "quick15"
        private const val MAX_SHARED_TEXT_CHARS = 8192
        private const val MAX_SHARED_IMAGE_EDGE_PX = 1024
        private const val MAX_SHARED_IMAGE_DATA_URL_BYTES = 195_000
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ButceProNativePlugin::class.java)
        super.onCreate(savedInstanceState)

        configureWindowInsetsController()
        val webView = bridge?.webView
        configureWebView(webView)
        ButceProBridgeHolder.setActivity(this)
        ButceProBridgeHolder.setWebView(webView)

        bridge?.addWebViewListener(object : WebViewListener() {
            override fun onPageLoaded(loadedWebView: WebView?) {
                if (isFinishing || isDestroyed) return
                if (loadedWebView != null) {
                    ButceProBridgeHolder.setWebView(loadedWebView)
                }
                ButceProBridgeHolder.applyInsetsToWebView()
                dispatchPendingSharedContentIfReady()
            }
        })

        setupSafeAreaInsetsListener(webView)
        handleLaunchIntent(intent, dispatchImmediate = true)
    }

    override fun onResume() {
        super.onResume()
        if (isFinishing || isDestroyed) return
        ButceProBridgeHolder.applyInsetsToWebView()
        findViewById<View>(android.R.id.content)?.let { ViewCompat.requestApplyInsets(it) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleLaunchIntent(intent, dispatchImmediate = true)
    }

    override fun onDestroy() {
        findViewById<View>(android.R.id.content)?.let { contentRoot ->
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, null)
        }
        shareExecutor.shutdown()
        ButceProBridgeHolder.clearIfMatches(this)
        super.onDestroy()
    }

    private fun configureWindowInsetsController() {
        try {
            val win = window ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                WindowCompat.setDecorFitsSystemWindows(win, false)
            }
            WindowCompat.getInsetsController(win, win.decorView).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } catch (_: Throwable) {
        }
    }

    private fun configureWebView(webView: WebView?) {
        val wv = webView ?: return
        wv.overScrollMode = View.OVER_SCROLL_NEVER
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            wv.isForceDarkAllowed = false
        }
        wv.settings.apply {
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
        }
    }

    private fun setupSafeAreaInsetsListener(webView: WebView?) {
        val contentRoot = findViewById<View>(android.R.id.content) ?: return
        ViewCompat.setOnApplyWindowInsetsListener(contentRoot) { view, windowInsets ->
            val applied = ViewCompat.onApplyWindowInsets(view, windowInsets)
            val barsAndCutout = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            view.post {
                if (isFinishing || isDestroyed) return@post
                val density = resources.displayMetrics.density.coerceAtLeast(1f)
                val rootLoc = IntArray(2)
                val wvLoc = IntArray(2)
                view.getLocationInWindow(rootLoc)
                val wv = bridge?.webView ?: ButceProBridgeHolder.getWebView() ?: webView
                wv?.getLocationInWindow(wvLoc)
                val hasLayout = wv != null && view.width > 0 && view.height > 0 && wv.width > 0 && wv.height > 0
                val alreadyTop = if (hasLayout) (wvLoc[1] - rootLoc[1]).coerceAtLeast(0) else 0
                val alreadyBottom = if (hasLayout) ((rootLoc[1] + view.height) - (wvLoc[1] + (wv?.height ?: 0))).coerceAtLeast(0) else 0
                val alreadyLeft = if (hasLayout) (wvLoc[0] - rootLoc[0]).coerceAtLeast(0) else 0
                val alreadyRight = if (hasLayout) ((rootLoc[0] + view.width) - (wvLoc[0] + (wv?.width ?: 0))).coerceAtLeast(0) else 0
                val remTop = (barsAndCutout.top - alreadyTop).coerceAtLeast(0)
                val remBottom = (barsAndCutout.bottom - alreadyBottom).coerceAtLeast(0)
                val remLeft = (barsAndCutout.left - alreadyLeft).coerceAtLeast(0)
                val remRight = (barsAndCutout.right - alreadyRight).coerceAtLeast(0)
                val remIme = (imeInsets.bottom - alreadyBottom).coerceAtLeast(0)
                ButceProBridgeHolder.updateInsets(
                    remTop / density,
                    remBottom / density,
                    remLeft / density,
                    remRight / density,
                    remIme / density
                )
                ButceProBridgeHolder.applyInsetsToWebView()
            }
            applied
        }
        ViewCompat.requestApplyInsets(contentRoot)
    }

    private fun handleLaunchIntent(launchIntent: Intent?, dispatchImmediate: Boolean) {
        if (launchIntent == null) return

        if (launchIntent.getBooleanExtra(EXTRA_OPEN_QUICK15, false)) {
            launchIntent.removeExtra(EXTRA_OPEN_QUICK15)
            PendingActionStore.setPendingAction(applicationContext, ACTION_QUICK15)
            if (dispatchImmediate && ButceProBridgeHolder.isReady()) {
                ButceProBridgeHolder.evaluateJavascript(
                    "window.ButceProNativeBridge && window.ButceProNativeBridge.openQuick15()"
                ) { result ->
                    if (result == "true") {
                        PendingActionStore.consumePendingAction(applicationContext)
                    }
                }
            }
        }

        if (Intent.ACTION_SEND == launchIntent.action) {
            handleIncomingShareIntent(launchIntent, dispatchImmediate)
            launchIntent.action = Intent.ACTION_MAIN
        }
    }

    private data class SharedStreamMetadata(
        val displayName: String?,
        val fileSize: Long?
    )

    private fun handleIncomingShareIntent(shareIntent: Intent, dispatchImmediate: Boolean) {
        val rawText = shareIntent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
            ?.take(MAX_SHARED_TEXT_CHARS)
        val subject = shareIntent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString()
            ?.take(512)
        val rawMimeType = shareIntent.type.orEmpty().trim()
        val streamUri = readStreamUriExtra(shareIntent)

        if (streamUri == null) {
            val payload = buildSharedPayload(
                rawText = rawText,
                subject = subject,
                rawMimeType = rawMimeType,
                streamUri = null
            )
            storeAndDispatchSharedPayload(payload, dispatchImmediate)
            return
        }

        if (shareExecutor.isShutdown) return
        try {
            shareExecutor.execute {
                try {
                    val payload = buildSharedPayload(
                        rawText = rawText,
                        subject = subject,
                        rawMimeType = rawMimeType,
                        streamUri = streamUri
                    )
                    storeAndDispatchSharedPayload(payload, dispatchImmediate)
                } catch (_: Throwable) {
                }
            }
        } catch (_: RejectedExecutionException) {
        }
    }

    private fun buildSharedPayload(
        rawText: String?,
        subject: String?,
        rawMimeType: String,
        streamUri: Uri?
    ): JSONObject {
        val resolvedMimeType = if (rawMimeType.isBlank() || rawMimeType == "*/*") {
            streamUri?.let {
                try {
                    contentResolver.getType(it)
                } catch (_: Throwable) {
                    null
                }
            }.orEmpty().trim().ifBlank { rawMimeType }
        } else {
            rawMimeType
        }
        val streamMeta = streamUri?.let { resolveStreamMetadata(it) }
        val fileName = streamMeta?.displayName
            ?.takeIf { it.isNotBlank() }
            ?: if (resolvedMimeType.equals("application/pdf", ignoreCase = true)) "belge.pdf" else null
        val textFromPlainStream = if (rawText.isNullOrBlank() && resolvedMimeType.startsWith("text/", ignoreCase = true) && streamUri != null) {
            readSmallPlainTextUri(streamUri)
        } else {
            null
        }
        val effectiveText = rawText?.takeIf { it.isNotBlank() } ?: textFromPlainStream.orEmpty()
        val sharedImageDataUrl = if (streamUri != null && isImageShare(resolvedMimeType, fileName)) {
            readCompressedImageDataUrl(streamUri)
        } else {
            null
        }
        val parsed = VardenkShareHelper.parseSharedReceipt(effectiveText, subject, fileName)

        return JSONObject().apply {
            put("text", effectiveText)
            put("subject", subject?.takeIf { it.isNotBlank() } ?: fileName.orEmpty())
            put("mimeType", resolvedMimeType)
            put("fileName", fileName.orEmpty())
            if (streamMeta?.fileSize != null && streamMeta.fileSize >= 0L) {
                put("fileSize", streamMeta.fileSize)
            }
            put("uri", streamUri?.toString().orEmpty())
            if (!sharedImageDataUrl.isNullOrBlank()) {
                put("sharedImageDataUrl", sharedImageDataUrl)
            }
            put("title", parsed.title)
            put("type", parsed.type)
            if (parsed.amount != null) put("amount", parsed.amount)
            if (!parsed.dateIso.isNullOrBlank()) put("date", parsed.dateIso)
        }
    }

    private fun storeAndDispatchSharedPayload(payload: JSONObject, dispatchImmediate: Boolean) {
        PendingActionStore.setPendingSharedContent(applicationContext, payload.toString())
        if (dispatchImmediate && !isFinishing && !isDestroyed) {
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    dispatchPendingSharedContentIfReady()
                }
            }
        }
    }

    private fun dispatchPendingSharedContentIfReady() {
        if (!ButceProBridgeHolder.isReady()) return
        val claimed = PendingActionStore.claimPendingSharedContent(applicationContext) ?: return
        val safeQuotedJson = JSONObject.quote(claimed.payloadJson)
            .replace("\u2028", "\\u2028")
            .replace("\u2029", "\\u2029")
        val script = "(function(){try{" +
            "if(!window.ButceProNativeBridge)return false;" +
            "var d=JSON.parse(" + safeQuotedJson + ");" +
            "window.dispatchEvent(new CustomEvent('butcepro:shared-content',{detail:d}));" +
            "return true;" +
            "}catch(e){return false;}})()"
        ButceProBridgeHolder.evaluateJavascript(script) { result ->
            if (result == "true") {
                PendingActionStore.confirmPendingSharedContent(applicationContext, claimed.shareId)
            } else {
                PendingActionStore.releasePendingSharedContent(claimed.shareId)
            }
        }
    }

    private fun readStreamUriExtra(intent: Intent): Uri? {
        val fromExtra = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
        } catch (_: Throwable) {
            null
        }
        if (fromExtra != null) return fromExtra
        return try {
            val clip = intent.clipData
            if (clip != null && clip.itemCount > 0) clip.getItemAt(0)?.uri else null
        } catch (_: Throwable) {
            null
        }
    }

    private fun isImageShare(mimeType: String, fileName: String?): Boolean {
        if (mimeType.startsWith("image/", ignoreCase = true)) return true
        if (mimeType.equals("application/pdf", ignoreCase = true)) return false
        if (mimeType.startsWith("text/", ignoreCase = true)) return false
        val lowerName = fileName?.lowercase(Locale.ROOT).orEmpty()
        return lowerName.endsWith(".jpg") ||
            lowerName.endsWith(".jpeg") ||
            lowerName.endsWith(".png") ||
            lowerName.endsWith(".webp")
    }

    private fun resolveStreamMetadata(uri: Uri): SharedStreamMetadata {
        var displayName: String? = null
        var fileSize: Long? = null
        try {
            contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (nameIdx >= 0) {
                        displayName = cursor.getString(nameIdx)?.trim()?.takeIf { it.isNotEmpty() }
                    }
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                        val rawSize = cursor.getLong(sizeIdx)
                        if (rawSize >= 0L) fileSize = rawSize
                    }
                }
            }
        } catch (_: Throwable) {
        }
        if (displayName.isNullOrBlank()) {
            displayName = uri.lastPathSegment?.trim()?.takeIf { it.isNotEmpty() }
        }
        if (fileSize == null) {
            fileSize = try {
                contentResolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
                    if (afd.length >= 0L) afd.length else null
                }
            } catch (_: Throwable) {
                null
            }
        }
        return SharedStreamMetadata(displayName = displayName, fileSize = fileSize)
    }

    private fun readExifRotationDegrees(uri: Uri): Float {
        return try {
            contentResolver.openInputStream(uri)?.use { exifStream ->
                val exif = ExifInterface(exifStream)
                val orientation = exif.getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )
                VardenkImageHelper.exifOrientationToDegrees(orientation)
            } ?: 0f
        } catch (_: Throwable) {
            0f
        }
    }

    private fun readCompressedImageDataUrl(uri: Uri): String? {
        var bitmap: Bitmap? = null
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            contentResolver.openInputStream(uri)?.use { input ->
                BitmapFactory.decodeStream(input, null, bounds)
            }
            val srcW = bounds.outWidth
            val srcH = bounds.outHeight
            val sampleSize = VardenkImageHelper.computeSafeSampleSize(
                srcWidth = srcW,
                srcHeight = srcH,
                maxEdgePx = MAX_SHARED_IMAGE_EDGE_PX
            ) ?: return null

            val rotationDegrees = readExifRotationDegrees(uri)

            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            var current = contentResolver.openInputStream(uri)?.use { input ->
                BitmapFactory.decodeStream(input, null, decodeOpts)
            } ?: return null
            bitmap = current

            if (rotationDegrees != 0f) {
                val matrix = Matrix().apply { postRotate(rotationDegrees) }
                val rotated = Bitmap.createBitmap(
                    current,
                    0,
                    0,
                    current.width,
                    current.height,
                    matrix,
                    true
                )
                if (rotated !== current) current.recycle()
                current = rotated
                bitmap = current
            }

            val maxEdge = maxOf(current.width, current.height)
            if (maxEdge > MAX_SHARED_IMAGE_EDGE_PX) {
                val ratio = MAX_SHARED_IMAGE_EDGE_PX.toFloat() / maxEdge.toFloat()
                val targetW = (current.width * ratio).toInt().coerceAtLeast(1)
                val targetH = (current.height * ratio).toInt().coerceAtLeast(1)
                val scaled = Bitmap.createScaledBitmap(current, targetW, targetH, true)
                if (scaled !== current) current.recycle()
                current = scaled
                bitmap = current
            }

            val prefix = "data:image/jpeg;base64,"
            val out = ByteArrayOutputStream()
            for (scaleRound in 0..2) {
                val qualities = if (scaleRound == 0) intArrayOf(78, 62, 46) else intArrayOf(64, 46)
                for (quality in qualities) {
                    out.reset()
                    current.compress(Bitmap.CompressFormat.JPEG, quality, out)
                    val encoded = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                    val dataUrl = prefix + encoded
                    if (dataUrl.length <= MAX_SHARED_IMAGE_DATA_URL_BYTES) {
                        return dataUrl
                    }
                }
                val nextW = (current.width * 0.7f).toInt().coerceAtLeast(1)
                val nextH = (current.height * 0.7f).toInt().coerceAtLeast(1)
                if (nextW == current.width && nextH == current.height) break
                val smaller = Bitmap.createScaledBitmap(current, nextW, nextH, true)
                if (smaller !== current) current.recycle()
                current = smaller
                bitmap = current
            }
            null
        } catch (_: Throwable) {
            null
        } finally {
            try {
                bitmap?.let { if (!it.isRecycled) it.recycle() }
            } catch (_: Throwable) {
            }
        }
    }

    private fun readSmallPlainTextUri(uri: Uri): String? {
        return try {
            contentResolver.openInputStream(uri)?.use { input ->
                InputStreamReader(input, Charsets.UTF_8).use { reader ->
                    val sb = StringBuilder()
                    val buf = CharArray(2048)
                    while (sb.length < MAX_SHARED_TEXT_CHARS) {
                        val remaining = MAX_SHARED_TEXT_CHARS - sb.length
                        val count = reader.read(buf, 0, minOf(buf.size, remaining))
                        if (count <= 0) break
                        sb.append(buf, 0, count)
                    }
                    sb.toString().trim().takeIf { it.isNotEmpty() }
                }
            }
        } catch (_: Throwable) {
            null
        }
    }
}
