package com.butcepro.app

import android.Manifest
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.view.WindowManager
import androidx.annotation.RequiresApi
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import javax.net.ssl.HttpsURLConnection

@CapacitorPlugin(
    name = "ButceProNative",
    permissions = [
        Permission(strings = [Manifest.permission.CAMERA], alias = "camera")
    ]
)
class ButceProNativePlugin : Plugin() {

    companion object {
        internal const val FALLBACK_VERSION_NAME = "8.0.0"
        internal const val FALLBACK_VERSION_CODE = 27L
    }

    private val vaultLock = Any()
    private val sqliteStore by lazy { VardenkSqliteStore(context.applicationContext) }
    private val secureStore by lazy { VardenkSecureStore(context.applicationContext) }
    private val sqlExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val backgroundSyncExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val vaultMetaCachePrefs by lazy {
        context.applicationContext.getSharedPreferences("vardenk_vault_meta_cache_v1", Context.MODE_PRIVATE)
    }
    private val sharedVaultMetaCache = ConcurrentHashMap<String, CachedVaultMeta>()

    override fun load() {
        super.load()
        bridge?.webView?.let { ButceProBridgeHolder.setWebView(it) }
    }

    override fun handleOnPause() {
        super.handleOnPause()
        triggerBackgroundGistPushIfNeeded()
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        sqlExecutor.shutdown()
        backgroundSyncExecutor.shutdown()
    }

    @PluginMethod
    fun flushQueuedNotifications(call: PluginCall) {
        val items = NotificationFeatureBridge.flushQueuedNotifications(context)
        call.resolve(JSObject().put("items", items))
    }

    @PluginMethod
    fun ackQueuedNotifications(call: PluginCall) {
        val idsArray = call.getArray("ids")
        val ids = ArrayList<Long>()
        if (idsArray != null) {
            for (i in 0 until idsArray.length()) {
                val raw = idsArray.opt(i)
                val parsed = when (raw) {
                    is Number -> raw.toLong()
                    is String -> raw.toLongOrNull()
                    else -> null
                }
                if (parsed != null && parsed > 0L) {
                    ids.add(parsed)
                }
            }
        }
        val removed = NotificationFeatureBridge.ackQueuedNotifications(context, ids)
        call.resolve(JSObject().put("removed", removed))
    }

    @PluginMethod
    fun checkBiometricAvailable(call: PluginCall) {
        val statusCode = BiometricManager.from(context).canAuthenticate(allowedAuthenticators())
        val (available, status) = mapBiometricStatus(statusCode)
        call.resolve(
            JSObject()
                .put("available", available)
                .put("status", status)
        )
    }

    @PluginMethod
    fun authenticateBiometric(call: PluginCall) {
        val fragmentActivity = activity as? FragmentActivity
        if (fragmentActivity == null || fragmentActivity.isFinishing) {
            call.resolve(
                JSObject()
                    .put("authenticated", false)
                    .put("reason", "activity_unavailable")
            )
            return
        }

        val authenticators = allowedAuthenticators()
        val canAuth = BiometricManager.from(fragmentActivity).canAuthenticate(authenticators)
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            val (_, status) = mapBiometricStatus(canAuth)
            call.resolve(
                JSObject()
                    .put("authenticated", false)
                    .put("reason", status)
            )
            return
        }

        val title = call.getString("title")?.takeIf { it.isNotBlank() }
            ?: "Vardenk Biyometrik Doğrulama"
        val subtitle = call.getString("subtitle")?.takeIf { it.isNotBlank() }
            ?: "Parmak izi veya cihaz kilidi ile devam edin"
        val negativeButtonText = call.getString("negativeButtonText")?.takeIf { it.isNotBlank() }
            ?: "PIN ile Devam Et"

        fragmentActivity.runOnUiThread {
            var completed = false
            val executor = ContextCompat.getMainExecutor(fragmentActivity)
            val callback = object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    if (completed) return
                    completed = true
                    call.resolve(JSObject().put("authenticated", true))
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    if (completed) return
                    completed = true
                    call.resolve(
                        JSObject()
                            .put("authenticated", false)
                            .put("reason", errString.toString().ifBlank { "error_$errorCode" })
                    )
                }

                override fun onAuthenticationFailed() {
                    // Single biometric attempt failed; keep prompt open until success or terminal error.
                }
            }

            try {
                val prompt = BiometricPrompt(fragmentActivity, executor, callback)
                val builder = BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    builder.setAllowedAuthenticators(authenticators)
                } else {
                    builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                    builder.setNegativeButtonText(negativeButtonText)
                }

                prompt.authenticate(builder.build())
            } catch (ex: Exception) {
                if (!completed) {
                    completed = true
                    call.resolve(
                        JSObject()
                            .put("authenticated", false)
                            .put("reason", ex.message ?: "biometric_error")
                    )
                }
            }
        }
    }

    @PluginMethod
    fun updateWidgetSummary(call: PluginCall) {
        val summary = WidgetSummary(
            month = call.getString("month") ?: "",
            netWorth = optDouble(call, "netWorth", 0.0),
            remainingBudget = optDouble(call, "remainingBudget", 0.0),
            dailySafe = optDouble(call, "dailySafe", 0.0),
            monthlyIncome = optDouble(call, "monthlyIncome", 0.0),
            monthlyExpense = optDouble(call, "monthlyExpense", 0.0),
            currency = call.getString("currency")?.ifBlank { "₺" } ?: "₺",
            updatedAt = System.currentTimeMillis()
        )
        WidgetSummaryStore(context).save(summary)
        ButceProWidgetProvider.requestUpdateAll(context)
        call.resolve(JSObject().put("updated", true))
    }

    @PluginMethod
    fun getPermissionsStatus(call: PluginCall) {
        val supported = NotificationFeatureBridge.SUPPORTED
        val notifEnabled = supported && NotificationFeatureBridge.isListenerEnabled(context)
        val batteryIgnored = NotificationFeatureBridge.isBatteryOptimizationIgnored(context)
        val cameraGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        val pendingCount = NotificationFeatureBridge.getPendingCount(context)

        call.resolve(
            JSObject()
                .put("notificationListenerEnabled", notifEnabled)
                .put("notificationListenerSupported", supported)
                .put("distributionFlavor", NotificationFeatureBridge.FLAVOR_NAME)
                .put("batteryOptimizationIgnored", batteryIgnored)
                .put("cameraGranted", cameraGranted)
                .put("pendingNotificationCount", pendingCount)
        )
    }

    @PluginMethod
    fun openNotificationListenerSettings(call: PluginCall) {
        val result = NotificationFeatureBridge.openListenerSettings { intent ->
            startSettingsIntent(intent)
        }
        call.resolve(result)
    }

    @PluginMethod
    fun openBatteryOptimizationSettings(call: PluginCall) {
        val opened = NotificationFeatureBridge.openBatterySettings(context) { intent ->
            startSettingsIntent(intent)
        }
        call.resolve(JSObject().put("opened", opened))
    }

    @PluginMethod
    fun requestCameraPermission(call: PluginCall) {
        if (getPermissionState("camera") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("camera", call, "cameraPermissionCallback")
    }

    @PermissionCallback
    private fun cameraPermissionCallback(call: PluginCall) {
        val granted = getPermissionState("camera") == PermissionState.GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun consumePendingLaunchAction(call: PluginCall) {
        val sharedJson = PendingActionStore.consumePendingSharedContent(context)
        if (!sharedJson.isNullOrBlank()) {
            val sharedObj = try {
                JSObject(sharedJson)
            } catch (_: Throwable) {
                null
            }
            if (sharedObj != null) {
                call.resolve(
                    JSObject()
                        .put("action", "shared-content")
                        .put("sharedContent", sharedObj)
                )
                return
            }
        }
        val action = PendingActionStore.consumePendingAction(context)
        val result = JSObject()
        result.put("action", action ?: JSONObject.NULL)
        call.resolve(result)
    }

    @PluginMethod
    fun consumePendingSharedContent(call: PluginCall) {
        val sharedJson = PendingActionStore.consumePendingSharedContent(context)
        val sharedObj = if (!sharedJson.isNullOrBlank()) {
            try {
                JSObject(sharedJson)
            } catch (_: Throwable) {
                null
            }
        } else {
            null
        }
        if (sharedObj != null) {
            sharedObj.put("ok", true)
            call.resolve(sharedObj)
        } else {
            call.resolve(JSObject().put("ok", false))
        }
    }

    @PluginMethod
    fun secureStoreGet(call: PluginCall) {
        val key = optStringNullable(call, "key")?.trim().orEmpty()
        if (key.isEmpty()) {
            call.resolve(JSObject().put("ok", false).put("found", false).put("value", JSONObject.NULL))
            return
        }
        val (found, value) = secureStore.get(key)
        call.resolve(
            JSObject()
                .put("ok", true)
                .put("found", found)
                .put("value", if (found && value != null) value else JSONObject.NULL)
        )
    }

    @PluginMethod
    fun secureStoreSet(call: PluginCall) {
        val key = optStringNullable(call, "key")?.trim().orEmpty()
        if (key.isEmpty()) {
            call.resolve(JSObject().put("ok", false).put("reason", "empty_key"))
            return
        }
        val value = optStringNullable(call, "value") ?: ""
        val ok = secureStore.set(key, value)
        call.resolve(JSObject().put("ok", ok))
    }

    @PluginMethod
    fun secureStoreDelete(call: PluginCall) {
        val key = optStringNullable(call, "key")?.trim().orEmpty()
        if (key.isEmpty()) {
            call.resolve(JSObject().put("ok", false).put("reason", "empty_key"))
            return
        }
        val ok = secureStore.delete(key)
        call.resolve(JSObject().put("ok", ok))
    }

    @PluginMethod
    fun pushGistBackground(call: PluginCall) {
        val gistId = optStringNullable(call, "gistId")?.trim().orEmpty()
        val token = optStringNullable(call, "token")?.trim().orEmpty()
            .ifEmpty {
                secureStore.findFirstNonBlank(BackgroundPushPolicy.SECURE_TOKEN_KEY_PRIORITY).orEmpty()
            }
        val bodyJson = optStringNullable(call, "bodyJson")?.trim().orEmpty()
        if (gistId.isEmpty() || token.isEmpty() || bodyJson.isEmpty()) {
            call.resolve(JSObject().put("ok", false).put("reason", "missing_params"))
            return
        }
        val submitted = runBackgroundSyncAsync {
            val res = executeGistPatchHttps(gistId, token, bodyJson)
            call.resolve(res)
        }
        if (!submitted) {
            call.resolve(JSObject().put("ok", false).put("reason", "plugin_destroyed"))
        }
    }

    @PluginMethod
    fun simulateBankNotification(call: PluginCall) {
        val payload = call.getString("payload")?.trim().orEmpty()
        if (payload.isEmpty()) {
            call.reject("payload is required")
            return
        }
        val packageName = call.getString("packageName")?.trim().orEmpty()
        val epochMs = optLong(call, "epochMs", System.currentTimeMillis())

        NotificationFeatureBridge.simulateBankNotification(
            ctx = context,
            payload = payload,
            packageName = packageName,
            epochMs = epochMs
        ) { result ->
            call.resolve(result)
        }
    }

    @PluginMethod
    fun openExternalUrl(call: PluginCall) {
        val rawUrl = call.getString("url")?.trim().orEmpty()
        if (!rawUrl.startsWith("https://", ignoreCase = true)) {
            call.resolve(JSObject().put("opened", false).put("reason", "invalid_url"))
            return
        }
        val parsed = try {
            Uri.parse(rawUrl)
        } catch (_: Exception) {
            null
        }
        if (parsed == null || parsed.scheme?.equals("https", ignoreCase = true) != true || parsed.host.isNullOrBlank()) {
            call.resolve(JSObject().put("opened", false).put("reason", "invalid_url"))
            return
        }
        val viewIntent = Intent(Intent.ACTION_VIEW, parsed).apply {
            addCategory(Intent.CATEGORY_BROWSABLE)
        }
        val opened = startSettingsIntent(viewIntent)
        call.resolve(JSObject().put("opened", opened))
    }

    @PluginMethod
    fun getAppInfo(call: PluginCall) {
        val pkgName = context.packageName
        var versionName = FALLBACK_VERSION_NAME
        var versionCode = FALLBACK_VERSION_CODE
        try {
            val pm = context.packageManager
            val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(pkgName, PackageManager.PackageInfoFlags.of(0L))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(pkgName, 0)
            }
            versionName = pkgInfo.versionName ?: versionName
            versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkgInfo.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                pkgInfo.versionCode.toLong()
            }
        } catch (_: Throwable) {
            // Preserve fallback metadata if PackageManager lookup throws unexpectedly.
        }
        call.resolve(
            JSObject()
                .put("packageName", pkgName)
                .put("versionName", versionName)
                .put("versionCode", versionCode)
                .put("longVersionCode", versionCode)
                .put("flavor", NotificationFeatureBridge.FLAVOR_NAME)
        )
    }

    @PluginMethod
    fun syncSystemBars(call: PluginCall) {
        val rawColor = call.getString("color")?.trim().orEmpty()
        if (rawColor.isEmpty()) {
            call.reject("color is required")
            return
        }
        val parsedColor = try {
            Color.parseColor(rawColor)
        } catch (_: IllegalArgumentException) {
            call.reject("Invalid color: $rawColor")
            return
        }
        val isLight = call.getBoolean("isLight") ?: false
        val hostActivity = activity
        if (hostActivity == null || hostActivity.isFinishing || hostActivity.isDestroyed) {
            call.resolve(JSObject().put("synced", false))
            return
        }
        hostActivity.runOnUiThread {
            val window = hostActivity.window
            if (window == null) {
                call.resolve(JSObject().put("synced", false))
                return@runOnUiThread
            }
            window.decorView.setBackgroundColor(parsedColor)
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                @Suppress("DEPRECATION")
                window.statusBarColor = parsedColor
                @Suppress("DEPRECATION")
                window.navigationBarColor = parsedColor
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.isNavigationBarContrastEnforced = false
                }
            }
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightNavigationBars = isLight
                isAppearanceLightStatusBars = isLight
            }
            call.resolve(JSObject().put("synced", true))
        }
    }

    @PluginMethod
    fun saveLocalVaultBackup(call: PluginCall) {
        val rawJson = call.getString("stateJson")?.trim().orEmpty()
        val reason = call.getString("reason")?.trim()?.takeIf { it.isNotEmpty() } ?: "auto"
        val fallbackTs = optLong(call, "updatedAt", System.currentTimeMillis())

        val sanitized = sanitizeVaultStateJson(rawJson, fallbackTs)
        if (sanitized == null) {
            call.resolve(
                JSObject()
                    .put("ok", false)
                    .put("reason", "invalid_state")
            )
            return
        }

        val effectiveTs = sanitized.updatedAt
        val dateStr = formatUtcOrLocalDate(effectiveTs, "yyyy-MM-dd")
        val stampStr = formatUtcOrLocalDate(System.currentTimeMillis(), "yyyyMMdd-HHmmss")
        val preResetStamp = formatUtcOrLocalDate(System.currentTimeMillis(), "yyyy-MM-dd-HHmmss")

        try {
            synchronized(vaultLock) {
                val privateDir = getPrivateVaultDir()
                val latestFile = writePrivateAtomic(privateDir, "vardenk-latest.json", sanitized.json)
                val dailyFile = writePrivateAtomic(privateDir, "vardenk-$dateStr.json", sanitized.json)
                putVaultMetaCache(
                    privateCacheKey(latestFile),
                    latestFile.lastModified(),
                    latestFile.length(),
                    effectiveTs,
                    sanitized.isSampleData
                )
                putVaultMetaCache(
                    privateCacheKey(dailyFile),
                    dailyFile.lastModified(),
                    dailyFile.length(),
                    effectiveTs,
                    sanitized.isSampleData
                )

                if (reason == "pre-reset") {
                    val preFile = writePrivateAtomic(privateDir, "vardenk-pre-reset-$preResetStamp.json", sanitized.json)
                    putVaultMetaCache(
                        privateCacheKey(preFile),
                        preFile.lastModified(),
                        preFile.length(),
                        effectiveTs,
                        sanitized.isSampleData
                    )
                }
                prunePrivateVaultFiles(privateDir)
            }
        } catch (ex: Throwable) {
            call.resolve(
                JSObject()
                    .put("ok", false)
                    .put("reason", ex.message ?: "private_write_failed")
            )
            return
        }

        val sharedSurvives = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
        val sharedSaved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            synchronized(vaultLock) {
                saveSharedDownloadsVaultQ(
                    jsonContent = sanitized.json,
                    dateStr = dateStr,
                    stampStr = stampStr,
                    reason = reason,
                    effectiveTs = effectiveTs,
                    isSampleData = sanitized.isSampleData
                )
            }
        } else {
            false
        }

        call.resolve(
            JSObject()
                .put("ok", true)
                .put("location", "Downloads/Vardenk-Yedekler")
                .put("sharedSurvivesUninstall", sharedSurvives)
                .put("sharedSaved", sharedSaved)
                .put("updatedAt", effectiveTs)
        )
    }

    @PluginMethod
    fun readLatestLocalVaultBackup(call: PluginCall) {
        val chosen = synchronized(vaultLock) {
            var best: VaultCandidate? = null

            val privateDir = getPrivateVaultDir()
            if (privateDir.isDirectory) {
                val files = (privateDir.listFiles { f ->
                    f.isFile && f.name.endsWith(".json", ignoreCase = true)
                } ?: emptyArray()).sortedByDescending { it.lastModified() }
                for (file in files) {
                    val size = file.length()
                    if (size > 15L * 1024L * 1024L) continue
                    val modMs = file.lastModified()
                    val cached = getVaultMetaCache(privateCacheKey(file))
                    if (cached != null && cached.modMs == modMs && cached.size == size) {
                        if (best != null && !best.isSampleData && (cached.isSampleData || cached.updatedAt <= best.updatedAt)) {
                            continue
                        }
                    } else if (best != null && !best.isSampleData && modMs + 86_400_000L < best.updatedAt) {
                        break
                    }
                    val text = try {
                        file.readText(Charsets.UTF_8)
                    } catch (_: Throwable) {
                        continue
                    }
                    val parsed = sanitizeVaultStateJson(text, modMs) ?: continue
                    putVaultMetaCache(privateCacheKey(file), modMs, size, parsed.updatedAt, parsed.isSampleData)
                    best = pickBetterCandidate(
                        best,
                        VaultCandidate(
                            stateJson = parsed.json,
                            updatedAt = parsed.updatedAt,
                            isSampleData = parsed.isSampleData,
                            location = "files/vardenk-vault",
                            fileName = file.name,
                            isPrivate = true
                        )
                    )
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val sharedBest = readBestSharedDownloadsVaultQ(best)
                if (sharedBest != null) {
                    best = pickBetterCandidate(best, sharedBest)
                }
            }
            best
        }
        if (chosen == null) {
            call.resolve(
                JSObject()
                    .put("ok", false)
                    .put("reason", "not_found")
            )
            return
        }

        call.resolve(
            JSObject()
                .put("ok", true)
                .put("stateJson", chosen.stateJson)
                .put("updatedAt", chosen.updatedAt)
                .put("location", chosen.location)
                .put("fileName", chosen.fileName)
        )
    }

    @PluginMethod
    fun getVaultBackupInfo(call: PluginCall) {
        var privateExists = false
        var totalCount = 0
        var lastUpdatedAt = 0L
        val sharedSurvives = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q

        synchronized(vaultLock) {
            val privateDir = getPrivateVaultDir()
            val privateLatest = File(privateDir, "vardenk-latest.json")
            privateExists = privateLatest.isFile

            if (privateDir.isDirectory) {
                val files = privateDir.listFiles { f ->
                    f.isFile && f.name.endsWith(".json", ignoreCase = true)
                } ?: emptyArray()
                for (file in files) {
                    totalCount += 1
                    val modMs = file.lastModified()
                    val size = file.length()
                    val cacheKey = privateCacheKey(file)
                    val cached = getVaultMetaCache(cacheKey)
                    val parsedTs = if (cached != null && cached.modMs == modMs && cached.size == size) {
                        cached.updatedAt
                    } else {
                        var extractedTs = modMs
                        var isSample = false
                        if (size <= 15L * 1024L * 1024L) {
                            try {
                                val obj = JSONObject(file.readText(Charsets.UTF_8))
                                val rawTs = obj.optLong("_updatedAt", 0L)
                                if (rawTs > 0L) extractedTs = rawTs
                                isSample = obj.optBoolean("isSampleData", false)
                            } catch (_: Throwable) {
                            }
                        }
                        putVaultMetaCache(cacheKey, modMs, size, extractedTs, isSample)
                        extractedTs
                    }
                    if (parsedTs > lastUpdatedAt) {
                        lastUpdatedAt = parsedTs
                    }
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val sharedInfo = getSharedDownloadsVaultStatsQ()
                totalCount += sharedInfo.first
                if (sharedInfo.second > lastUpdatedAt) {
                    lastUpdatedAt = sharedInfo.second
                }
            }
        }

        call.resolve(
            JSObject()
                .put("supported", true)
                .put("sharedSurvivesUninstall", sharedSurvives)
                .put("location", "Downloads/Vardenk-Yedekler")
                .put("privateExists", privateExists)
                .put("count", totalCount)
                .put("lastUpdatedAt", lastUpdatedAt)
        )
    }

    @PluginMethod
    fun sqlSyncState(call: PluginCall) {
        val stateJson = optStringNullable(call, "stateJson")?.trim()
        if (stateJson.isNullOrEmpty()) {
            call.resolve(JSObject().put("ok", false).put("reason", "empty_state"))
            return
        }
        val incremental = optBool(call, "incremental", false)
        val dirtyTxIds = optStringList(call, "dirtyTxIds")
        val deletedTxIds = optStringList(call, "deletedTxIds")
        runSqlAsync(call) {
            sqliteStore.syncFromStateJson(
                stateJson = stateJson,
                incremental = incremental,
                dirtyTxIds = dirtyTxIds,
                deletedTxIds = deletedTxIds
            )
        }
    }

    @PluginMethod
    fun sqlLoadState(call: PluginCall) {
        runSqlAsync(call) {
            sqliteStore.loadStateJson()
        }
    }

    @PluginMethod
    fun sqlSearchTransactions(call: PluginCall) {
        val query = optStringNullable(call, "query")
        val year = optIntNullable(call, "year")
        val monthKey = optStringNullable(call, "monthKey")
        val type = optStringNullable(call, "type")
        val categoryId = optStringNullable(call, "categoryId")
        val merchantId = optStringNullable(call, "merchantId")
        val method = optStringNullable(call, "method")
        val onlyUnreviewed = optBool(call, "onlyUnreviewed", false)
        val onlyWithItems = optBool(call, "onlyWithItems", false)
        val sort = optStringNullable(call, "sort") ?: "date-desc"
        val limit = (optIntNullable(call, "limit") ?: 200).coerceIn(1, 5000)
        val offset = (optIntNullable(call, "offset") ?: 0).coerceAtLeast(0)
        val profileId = optStringNullable(call, "profileId")

        runSqlAsync(call) {
            sqliteStore.searchTransactions(
                query = query,
                year = year,
                monthKey = monthKey,
                type = type,
                categoryId = categoryId,
                merchantId = merchantId,
                method = method,
                onlyUnreviewed = onlyUnreviewed,
                onlyWithItems = onlyWithItems,
                sort = sort,
                limit = limit,
                offset = offset,
                profileId = profileId
            )
        }
    }

    @PluginMethod
    fun sqlGetAnalytics(call: PluginCall) {
        val year = optIntNullable(call, "year")
        val profileId = optStringNullable(call, "profileId")
        runSqlAsync(call) {
            sqliteStore.getMultiYearAnalytics(year = year, profileId = profileId)
        }
    }

    @PluginMethod
    fun sqlGetStats(call: PluginCall) {
        runSqlAsync(call) {
            sqliteStore.getStats()
        }
    }

    private data class SanitizedVaultState(
        val json: String,
        val updatedAt: Long,
        val isSampleData: Boolean
    )

    private data class CachedVaultMeta(
        val modMs: Long,
        val size: Long,
        val updatedAt: Long,
        val isSampleData: Boolean
    )

    private data class VaultCandidate(
        val stateJson: String,
        val updatedAt: Long,
        val isSampleData: Boolean,
        val location: String,
        val fileName: String,
        val isPrivate: Boolean
    )

    private fun getPrivateVaultDir(): File {
        val dir = File(context.filesDir, "vardenk-vault")
        if (!dir.exists()) {
            dir.mkdirs()
        }
        return dir
    }

    private fun privateCacheKey(file: File): String = "priv_${file.name}"

    private fun sharedCacheKey(id: Long): String = "shared_$id"

    private fun getVaultMetaCache(key: String): CachedVaultMeta? {
        sharedVaultMetaCache[key]?.let { return it }
        val raw = vaultMetaCachePrefs.getString(key, null) ?: return null
        val parts = raw.split('|')
        if (parts.size != 4) return null
        val modMs = parts[0].toLongOrNull() ?: return null
        val size = parts[1].toLongOrNull() ?: return null
        val updatedAt = parts[2].toLongOrNull() ?: return null
        val isSample = parts[3] == "1"
        return CachedVaultMeta(modMs, size, updatedAt, isSample).also {
            sharedVaultMetaCache[key] = it
        }
    }

    private fun putVaultMetaCache(
        key: String,
        modMs: Long,
        size: Long,
        updatedAt: Long,
        isSampleData: Boolean
    ) {
        val meta = CachedVaultMeta(modMs, size, updatedAt, isSampleData)
        sharedVaultMetaCache[key] = meta
        val packed = "$modMs|$size|$updatedAt|${if (isSampleData) "1" else "0"}"
        vaultMetaCachePrefs.edit().putString(key, packed).apply()
    }

    private fun sanitizeVaultStateJson(rawJson: String, fallbackUpdatedAt: Long): SanitizedVaultState? {
        if (rawJson.isBlank()) return null
        return try {
            val obj = JSONObject(rawJson)
            val cats = obj.opt("categories")
            val txs = obj.opt("transactions")
            if (cats !is JSONArray || txs !is JSONArray) return null
            VardenkVaultSanitizer.stripSecretsFromJsonObject(obj)
            val rawUpdated = obj.optLong("_updatedAt", 0L)
            val updatedAt = if (rawUpdated > 0L) rawUpdated else fallbackUpdatedAt
            val isSample = obj.optBoolean("isSampleData", false)
            SanitizedVaultState(
                json = obj.toString(),
                updatedAt = updatedAt,
                isSampleData = isSample
            )
        } catch (_: Throwable) {
            null
        }
    }

    private fun writePrivateAtomic(dir: File, fileName: String, content: String): File {
        if (!dir.exists()) dir.mkdirs()
        val tmp = File(dir, "$fileName.tmp.${System.nanoTime()}")
        val target = File(dir, fileName)
        tmp.writeText(content, Charsets.UTF_8)
        if (!tmp.renameTo(target)) {
            target.writeText(content, Charsets.UTF_8)
            tmp.delete()
        }
        return target
    }

    private fun prunePrivateVaultFiles(dir: File) {
        val files = dir.listFiles { f ->
            f.isFile && f.name.endsWith(".json", ignoreCase = true)
        } ?: return
        val byName = HashMap<String, File>(files.size)
        val entries = ArrayList<VaultFileEntry>(files.size)
        for (f in files) {
            byName[f.name] = f
            entries.add(VaultFileEntry(name = f.name, sortKey = f.lastModified()))
        }
        val toDelete = VardenkVaultPruner.selectFilesToPrune(entries, maxDaily = 14, maxPreReset = 5)
        for (entry in toDelete) {
            try {
                byName[entry.name]?.delete()
                byName[entry.name]?.let { vaultMetaCachePrefs.edit().remove(privateCacheKey(it)).apply() }
            } catch (_: Throwable) {
                // Best-effort cleanup
            }
        }
    }

    private fun formatUtcOrLocalDate(epochMs: Long, pattern: String): String {
        val safeTs = if (epochMs > 0L) epochMs else System.currentTimeMillis()
        return SimpleDateFormat(pattern, Locale.US).format(Date(safeTs))
    }

    private fun pickBetterCandidate(current: VaultCandidate?, next: VaultCandidate): VaultCandidate {
        if (current == null) return next
        if (current.isSampleData && !next.isSampleData) return next
        if (!current.isSampleData && next.isSampleData) return current
        if (next.updatedAt > current.updatedAt) return next
        if (next.updatedAt == current.updatedAt && next.isPrivate && !current.isPrivate) return next
        return current
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun saveSharedDownloadsVaultQ(
        jsonContent: String,
        dateStr: String,
        stampStr: String,
        reason: String,
        effectiveTs: Long,
        isSampleData: Boolean
    ): Boolean {
        val resolver = context.contentResolver
        val relativeDir = Environment.DIRECTORY_DOWNLOADS + "/Vardenk-Yedekler"
        val bytes = jsonContent.toByteArray(Charsets.UTF_8)
        var anySaved = false

        val latestUri = upsertSharedVaultFileQ(resolver, relativeDir, "vardenk-latest.json", bytes)
            ?: insertSharedVaultFileQ(resolver, relativeDir, "vardenk-auto-$stampStr.json", bytes)
        if (latestUri != null) {
            anySaved = true
            cacheWrittenSharedUriMeta(latestUri, bytes.size.toLong(), effectiveTs, isSampleData)
        }

        val dailyName = "vardenk-$dateStr.json"
        val dailyUri = upsertSharedVaultFileQ(resolver, relativeDir, dailyName, bytes)
            ?: insertSharedVaultFileQ(resolver, relativeDir, "vardenk-$dateStr-$stampStr.json", bytes)
        if (dailyUri != null) {
            anySaved = true
            cacheWrittenSharedUriMeta(dailyUri, bytes.size.toLong(), effectiveTs, isSampleData)
        }

        if (reason == "pre-reset") {
            val preUri = insertSharedVaultFileQ(resolver, relativeDir, "vardenk-pre-reset-$stampStr.json", bytes)
            if (preUri != null) {
                cacheWrittenSharedUriMeta(preUri, bytes.size.toLong(), effectiveTs, isSampleData)
            }
        }

        pruneSharedDailyVaultQ(resolver, 14)
        return anySaved
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun cacheWrittenSharedUriMeta(uri: Uri, byteSize: Long, effectiveTs: Long, isSampleData: Boolean) {
        try {
            val id = ContentUris.parseId(uri)
            if (id <= 0L) return
            var modMs = System.currentTimeMillis()
            context.contentResolver.query(
                uri,
                arrayOf(MediaStore.MediaColumns.DATE_MODIFIED),
                null,
                null,
                null
            )?.use { c ->
                if (c.moveToFirst()) {
                    val m = c.getLong(0)
                    if (m > 0L) modMs = m * 1000L
                }
            }
            putVaultMetaCache(sharedCacheKey(id), modMs, byteSize, effectiveTs, isSampleData)
        } catch (_: Throwable) {
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun upsertSharedVaultFileQ(
        resolver: android.content.ContentResolver,
        relativeDir: String,
        displayName: String,
        bytes: ByteArray
    ): Uri? {
        val existingUri = findSharedVaultUriQ(resolver, displayName)
        if (existingUri != null) {
            try {
                resolver.openOutputStream(existingUri, "wt")?.use { out ->
                    out.write(bytes)
                    out.flush()
                    return existingUri
                }
            } catch (_: SecurityException) {
                // Owned by previous installation UID; fall back to inserting a fresh entry below.
            } catch (_: Throwable) {
                try {
                    resolver.openOutputStream(existingUri, "w")?.use { out ->
                        out.write(bytes)
                        out.flush()
                        return existingUri
                    }
                } catch (_: Throwable) {
                    // Fall back to fresh insert.
                }
            }
            return null
        }
        return insertSharedVaultFileQ(resolver, relativeDir, displayName, bytes)
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun insertSharedVaultFileQ(
        resolver: android.content.ContentResolver,
        relativeDir: String,
        displayName: String,
        bytes: ByteArray
    ): Uri? {
        return try {
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
                put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
                put(MediaStore.MediaColumns.RELATIVE_PATH, relativeDir)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
            try {
                resolver.openOutputStream(uri, "w")?.use { out ->
                    out.write(bytes)
                    out.flush()
                } ?: run {
                    resolver.delete(uri, null, null)
                    return null
                }
                val doneValues = ContentValues().apply {
                    put(MediaStore.MediaColumns.IS_PENDING, 0)
                }
                resolver.update(uri, doneValues, null, null)
                uri
            } catch (_: Throwable) {
                try {
                    resolver.delete(uri, null, null)
                } catch (_: Throwable) {
                }
                null
            }
        } catch (_: Throwable) {
            null
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun findSharedVaultUriQ(
        resolver: android.content.ContentResolver,
        displayName: String
    ): Uri? {
        return try {
            val projection = arrayOf(MediaStore.MediaColumns._ID)
            val selection = "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} = ?"
            val args = arrayOf("%Vardenk-Yedekler%", displayName)
            resolver.query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                args,
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val id = cursor.getLong(0)
                    ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
                } else {
                    null
                }
            }
        } catch (_: Throwable) {
            null
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun pruneSharedDailyVaultQ(
        resolver: android.content.ContentResolver,
        maxKeep: Int
    ) {
        try {
            val projection = arrayOf(
                MediaStore.MediaColumns._ID,
                MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.DATE_MODIFIED
            )
            val selection = "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} LIKE ?"
            val args = arrayOf("%Vardenk-Yedekler%", "vardenk-%.json")
            val entries = ArrayList<VaultFileEntry>()
            val uriById = HashMap<Long, Uri>()

            resolver.query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                args,
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(MediaStore.MediaColumns._ID)
                val nameIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME)
                val modIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED)
                if (idIdx < 0 || nameIdx < 0) return
                while (cursor.moveToNext()) {
                    val id = cursor.getLong(idIdx)
                    val name = cursor.getString(nameIdx) ?: continue
                    val modSec = if (modIdx >= 0) cursor.getLong(modIdx) else 0L
                    val uri = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
                    uriById[id] = uri
                    entries.add(VaultFileEntry(name = name, sortKey = modSec, id = id))
                }
            }

            val toPrune = VardenkVaultPruner.selectFilesToPrune(entries, maxDaily = maxKeep, maxPreReset = 5)
            for (item in toPrune) {
                val uri = uriById[item.id] ?: continue
                try {
                    resolver.delete(uri, null, null)
                    sharedVaultMetaCache.remove(sharedCacheKey(item.id))
                    vaultMetaCachePrefs.edit().remove(sharedCacheKey(item.id)).apply()
                } catch (_: Throwable) {
                    // Entries owned by older installs cannot be deleted without SAF; ignore safely.
                }
            }
        } catch (_: Throwable) {
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun readBestSharedDownloadsVaultQ(initialBest: VaultCandidate? = null): VaultCandidate? {
        val resolver = context.contentResolver
        var best: VaultCandidate? = initialBest
        try {
            val projection = arrayOf(
                MediaStore.MediaColumns._ID,
                MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.DATE_MODIFIED,
                MediaStore.MediaColumns.SIZE
            )
            val selection = "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} LIKE ?"
            val args = arrayOf("%Vardenk-Yedekler%", "%.json")
            resolver.query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                args,
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(MediaStore.MediaColumns._ID)
                val nameIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME)
                val modIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED)
                val sizeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE)
                if (idIdx < 0) return best

                while (cursor.moveToNext()) {
                    val id = cursor.getLong(idIdx)
                    val fileName = if (nameIdx >= 0) cursor.getString(nameIdx) ?: "vardenk.json" else "vardenk.json"
                    val modMs = if (modIdx >= 0) cursor.getLong(modIdx) * 1000L else 0L
                    val size = if (sizeIdx >= 0) cursor.getLong(sizeIdx) else 0L
                    if (size > 15L * 1024L * 1024L) continue

                    val cacheKey = sharedCacheKey(id)
                    val cached = getVaultMetaCache(cacheKey)
                    val curBest = best
                    if (cached != null && cached.modMs == modMs && cached.size == size) {
                        if (curBest != null && !curBest.isSampleData && (cached.isSampleData || cached.updatedAt <= curBest.updatedAt)) {
                            continue
                        }
                    } else if (curBest != null && !curBest.isSampleData && modMs + 86_400_000L < curBest.updatedAt) {
                        break
                    }

                    val uri = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
                    val text = try {
                        resolver.openInputStream(uri)?.use { input ->
                            input.bufferedReader(Charsets.UTF_8).readText()
                        }
                    } catch (_: Throwable) {
                        null
                    } ?: continue
                    val parsed = sanitizeVaultStateJson(text, modMs) ?: continue
                    putVaultMetaCache(cacheKey, modMs, size, parsed.updatedAt, parsed.isSampleData)
                    best = pickBetterCandidate(
                        best,
                        VaultCandidate(
                            stateJson = parsed.json,
                            updatedAt = parsed.updatedAt,
                            isSampleData = parsed.isSampleData,
                            location = "Downloads/Vardenk-Yedekler",
                            fileName = fileName,
                            isPrivate = false
                        )
                    )
                }
            }
        } catch (_: Throwable) {
        }
        return best
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun getSharedDownloadsVaultStatsQ(): Pair<Int, Long> {
        val resolver = context.contentResolver
        var count = 0
        var latestTs = 0L
        try {
            val projection = arrayOf(
                MediaStore.MediaColumns._ID,
                MediaStore.MediaColumns.DATE_MODIFIED,
                MediaStore.MediaColumns.SIZE
            )
            val selection = "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} LIKE ?"
            val args = arrayOf("%Vardenk-Yedekler%", "%.json")
            resolver.query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                args,
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(MediaStore.MediaColumns._ID)
                val modIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED)
                val sizeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE)
                if (idIdx < 0) return 0 to 0L
                while (cursor.moveToNext()) {
                    count += 1
                    val id = cursor.getLong(idIdx)
                    val modMs = if (modIdx >= 0) cursor.getLong(modIdx) * 1000L else 0L
                    val size = if (sizeIdx >= 0) cursor.getLong(sizeIdx) else 0L
                    val cacheKey = sharedCacheKey(id)
                    val cached = getVaultMetaCache(cacheKey)
                    val candTs = if (cached != null && cached.modMs == modMs && cached.size == size) {
                        cached.updatedAt
                    } else {
                        var extractedTs = modMs
                        var isSample = false
                        if (size <= 15L * 1024L * 1024L && (latestTs == 0L || modMs + 86_400_000L >= latestTs)) {
                            val uri = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
                            try {
                                resolver.openInputStream(uri)?.use { input ->
                                    val obj = JSONObject(input.bufferedReader(Charsets.UTF_8).readText())
                                    val parsedTs = obj.optLong("_updatedAt", 0L)
                                    if (parsedTs > extractedTs) extractedTs = parsedTs
                                    isSample = obj.optBoolean("isSampleData", false)
                                }
                            } catch (_: Throwable) {
                            }
                        }
                        putVaultMetaCache(cacheKey, modMs, size, extractedTs, isSample)
                        extractedTs
                    }
                    if (candTs > latestTs) {
                        latestTs = candTs
                    }
                }
            }
        } catch (_: Throwable) {
        }
        return count to latestTs
    }

    private fun triggerBackgroundGistPushIfNeeded() {
        if (backgroundSyncExecutor.isShutdown) return
        val wv = bridge?.webView ?: ButceProBridgeHolder.getWebView() ?: return
        val js = "(function(){try{" +
            "var sc=JSON.parse(localStorage.getItem('butcepro_cloud_sync_v1')||'{}');" +
            "var q=JSON.parse(localStorage.getItem('butcepro_sync_queue_v1')||'[]');" +
            "var st=localStorage.getItem('butcepro_state_v4')||'';" +
            "var ecRaw=localStorage.getItem('vardenk_e2ee_conf_v1')||'';" +
            "var ec={};try{ec=ecRaw?JSON.parse(ecRaw):{};}catch(_e){ec={enabled:Boolean(ecRaw)};}" +
            "var e2eeConfEnabled=Boolean(ec&&(ec.enabled===true||ec===true));" +
            "var e2eeConfLocked=Boolean(ec&&ec.locked===true);" +
            "var legacyE2ee=Boolean(localStorage.getItem('butcepro_e2ee_v1'));" +
            "var syncE2ee=Boolean(sc&&sc.e2eeEnabled);" +
            "return JSON.stringify({" +
            "gistId:sc.gistId||''," +
            "token:sc.token||''," +
            "autoSync:sc.autoSync!==false," +
            "pendingPush:Boolean(sc.pendingPush)||(Array.isArray(q)&&q.length>0)," +
            "lastCloudDailyBackupDate:sc.lastCloudDailyBackupDate||''," +
            "e2eeConfEnabled:e2eeConfEnabled," +
            "e2eeConfLocked:e2eeConfLocked," +
            "legacyE2eeFlag:legacyE2ee," +
            "syncE2eeFlag:syncE2ee," +
            "e2eeEnabled:e2eeConfEnabled||e2eeConfLocked||legacyE2ee||syncE2ee," +
            "stateJson:st" +
            "});}catch(e){return '';}})()"
        wv.post {
            try {
                if (!wv.isAttachedToWindow) return@post
                wv.evaluateJavascript(js) { rawResult ->
                    if (rawResult.isNullOrBlank() || rawResult == "null" || rawResult == "\"\"") return@evaluateJavascript
                    val unwrapped = try {
                        JSONTokener(rawResult).nextValue() as? String
                    } catch (_: Throwable) {
                        null
                    } ?: return@evaluateJavascript
                    if (unwrapped.isBlank() || backgroundSyncExecutor.isShutdown) return@evaluateJavascript
                    runBackgroundSyncAsync {
                        runBackgroundGistPushWorker(unwrapped)
                    }
                }
            } catch (_: Throwable) {
            }
        }
    }

    private fun runBackgroundSyncAsync(block: () -> Unit): Boolean {
        if (backgroundSyncExecutor.isShutdown) return false
        return try {
            backgroundSyncExecutor.execute {
                try {
                    block()
                } catch (_: Throwable) {
                }
            }
            true
        } catch (_: RejectedExecutionException) {
            false
        } catch (_: Throwable) {
            false
        }
    }

    private fun runBackgroundGistPushWorker(snapshotJson: String) {
        try {
            val info = JSONObject(snapshotJson)
            val autoSync = info.optBoolean("autoSync", true)
            val pendingPush = info.optBoolean("pendingPush", false)
            val e2eeConfEnabled = info.optBoolean("e2eeConfEnabled", false)
            val e2eeConfLocked = info.optBoolean("e2eeConfLocked", false)
            val legacyE2eeFlag = info.optBoolean("legacyE2eeFlag", false)
            val syncE2eeFlag = info.optBoolean("syncE2eeFlag", false) || info.optBoolean("e2eeEnabled", false)
            val preFlagsE2ee = BackgroundPushPolicy.isE2eeActive(
                e2eeConfEnabled = e2eeConfEnabled,
                e2eeConfLocked = e2eeConfLocked,
                legacyE2eeFlag = legacyE2eeFlag,
                syncE2eeFlag = syncE2eeFlag,
                payloadFormat = null
            )
            val gistId = info.optString("gistId", "").trim()
            val tokenFromConfig = info.optString("token", "").trim()
            val tokenFromSecure = if (tokenFromConfig.isEmpty()) {
                secureStore.findFirstNonBlank(BackgroundPushPolicy.SECURE_TOKEN_KEY_PRIORITY).orEmpty()
            } else {
                ""
            }
            val preDecision = BackgroundPushPolicy.canExecutePlaintextPush(
                autoSync = autoSync,
                pendingPush = pendingPush,
                e2eeActive = preFlagsE2ee,
                gistId = gistId,
                tokenFromSyncConfig = tokenFromConfig,
                tokenFromSecureStore = tokenFromSecure,
                payloadBytes = 60_000
            )
            if (!preDecision.allowed) return

            val rawState = info.optString("stateJson", "").trim().ifEmpty {
                sqliteStore.loadStateJson().optString("stateJson", "").trim()
            }
            if (rawState.isEmpty()) return

            val stateObj = JSONObject(rawState)
            val payloadFormat = stateObj.optString("format", "").ifBlank {
                if (stateObj.has("ciphertext") && stateObj.has("iv")) "vardenk-e2ee-v1" else ""
            }
            val e2eeActive = BackgroundPushPolicy.isE2eeActive(
                e2eeConfEnabled = e2eeConfEnabled,
                e2eeConfLocked = e2eeConfLocked,
                legacyE2eeFlag = legacyE2eeFlag,
                syncE2eeFlag = syncE2eeFlag,
                payloadFormat = payloadFormat
            )
            if (e2eeActive) return

            val pushedStateTs = stateObj.optLong("_updatedAt", 0L)
            VardenkVaultSanitizer.stripSecretsFromJsonObject(stateObj)
            val cleanStateJson = stateObj.toString()

            val filesObj = JSONObject()
                .put("butcepro-data.json", JSONObject().put("content", cleanStateJson))

            val todayStr = formatUtcOrLocalDate(System.currentTimeMillis(), "yyyy-MM-dd")
            val isSample = stateObj.optBoolean("isSampleData", false)
            val hasTx = (stateObj.optJSONArray("transactions")?.length() ?: 0) > 0
            val uploadedDailyBackup = !isSample && hasTx && info.optString("lastCloudDailyBackupDate", "") != todayStr
            if (uploadedDailyBackup) {
                filesObj.put("vardenk-backup-daily.json", JSONObject().put("content", cleanStateJson))
            }

            val bodyJson = JSONObject().put("files", filesObj).toString()
            val finalDecision = BackgroundPushPolicy.canExecutePlaintextPush(
                autoSync = autoSync,
                pendingPush = pendingPush,
                e2eeActive = e2eeActive,
                gistId = gistId,
                tokenFromSyncConfig = tokenFromConfig,
                tokenFromSecureStore = tokenFromSecure,
                payloadBytes = bodyJson.toByteArray(Charsets.UTF_8).size
            )
            if (!finalDecision.allowed) return

            val res = executeGistPatchHttps(gistId, finalDecision.resolvedToken, bodyJson)
            if (res.optBoolean("ok", false)) {
                val newEtag = res.optString("etag", "").trim()
                val etagUpdateJs = if (newEtag.isNotEmpty()) {
                    "sc.lastEtag=${JSONObject.quote(newEtag)};changed=true;"
                } else {
                    ""
                }
                val dailyUpdateJs = if (uploadedDailyBackup) {
                    "sc.lastCloudDailyBackupDate=${JSONObject.quote(todayStr)};changed=true;"
                } else {
                    ""
                }
                val clearScript = "(function(){try{" +
                    "var sc=JSON.parse(localStorage.getItem('butcepro_cloud_sync_v1')||'{}');" +
                    "var st=JSON.parse(localStorage.getItem('butcepro_state_v4')||'{}');" +
                    "var changed=false;" +
                    etagUpdateJs +
                    dailyUpdateJs +
                    "if((st._updatedAt||0)<=$pushedStateTs){sc.pendingPush=false;localStorage.setItem('butcepro_sync_queue_v1','[]');changed=true;}" +
                    "if(changed){localStorage.setItem('butcepro_cloud_sync_v1',JSON.stringify(sc));}" +
                    "}catch(e){}})()"
                ButceProBridgeHolder.evaluateJavascript(clearScript, null)
            }
            // Retry queue stays intact on HTTP/network failure so foreground sync retries safely.
        } catch (_: Throwable) {
        }
    }

    private fun executeGistPatchHttps(gistId: String, token: String, bodyJson: String): JSObject {
        var conn: HttpsURLConnection? = null
        return try {
            val encodedId = URLEncoder.encode(gistId, "UTF-8")
            val endpoint = URL("https://api.github.com/gists/$encodedId")
            conn = (endpoint.openConnection() as HttpsURLConnection).apply {
                requestMethod = "PATCH"
                connectTimeout = 12_000
                readTimeout = 20_000
                doOutput = true
                useCaches = false
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("User-Agent", "Vardenk-Android/$FALLBACK_VERSION_NAME")
            }
            val payloadBytes = bodyJson.toByteArray(Charsets.UTF_8)
            conn.setFixedLengthStreamingMode(payloadBytes.size)
            conn.outputStream.use { out ->
                out.write(payloadBytes)
                out.flush()
            }
            val code = conn.responseCode
            val etag = conn.getHeaderField("ETag").orEmpty()
            try {
                if (code in 200..299) {
                    conn.inputStream?.close()
                } else {
                    conn.errorStream?.close()
                }
            } catch (_: Throwable) {
            }
            if (code in 200..299) {
                JSObject().put("ok", true).put("status", code).put("etag", etag)
            } else {
                JSObject().put("ok", false).put("status", code)
            }
        } catch (ex: Throwable) {
            JSObject().put("ok", false).put("reason", ex.message ?: "https_patch_error")
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Throwable) {
            }
        }
    }

    private fun allowedAuthenticators(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.BIOMETRIC_WEAK
        }
    }

    private fun mapBiometricStatus(code: Int): Pair<Boolean, String> {
        return when (code) {
            BiometricManager.BIOMETRIC_SUCCESS -> true to "available"
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> false to "none_enrolled"
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> false to "no_hardware"
            BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> false to "hw_unavailable"
            BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED -> false to "security_update_required"
            BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED -> false to "unsupported"
            BiometricManager.BIOMETRIC_STATUS_UNKNOWN -> false to "unknown"
            else -> false to "unavailable"
        }
    }

    private fun startSettingsIntent(intent: Intent): Boolean {
        return try {
            val host = activity
            if (host != null && !host.isFinishing) {
                host.startActivity(intent)
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun optDouble(call: PluginCall, key: String, fallback: Double): Double {
        val raw = call.data?.opt(key) ?: return fallback
        val parsed = when (raw) {
            is Number -> raw.toDouble()
            is String -> raw.trim().toDoubleOrNull() ?: fallback
            else -> fallback
        }
        return if (parsed.isFinite()) parsed else fallback
    }

    private fun optLong(call: PluginCall, key: String, fallback: Long): Long {
        val raw = call.data?.opt(key) ?: return fallback
        return when (raw) {
            is Number -> raw.toLong()
            is String -> raw.toLongOrNull() ?: fallback
            else -> fallback
        }
    }

    private fun runSqlAsync(call: PluginCall, block: () -> JSObject) {
        if (sqlExecutor.isShutdown) {
            call.resolve(JSObject().put("ok", false).put("reason", "plugin_destroyed"))
            return
        }
        try {
            sqlExecutor.execute {
                try {
                    call.resolve(block())
                } catch (ex: Throwable) {
                    call.resolve(
                        JSObject()
                            .put("ok", false)
                            .put("reason", ex.message ?: "sqlite_error")
                    )
                }
            }
        } catch (ex: Throwable) {
            call.resolve(
                JSObject()
                    .put("ok", false)
                    .put("reason", ex.message ?: "sqlite_rejected")
            )
        }
    }

    private fun optStringNullable(call: PluginCall, key: String): String? {
        val data = call.data ?: return null
        if (data.isNull(key)) return null
        val raw = data.opt(key) ?: return null
        if (raw == JSONObject.NULL) return null
        return raw.toString()
    }

    private fun optStringList(call: PluginCall, key: String): List<String> {
        val data = call.data ?: return emptyList()
        if (data.isNull(key)) return emptyList()
        val arr = data.optJSONArray(key) ?: return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.optString(i, "").trim()
            if (item.isNotEmpty() && item != "null") {
                out.add(item)
            }
        }
        return out
    }

    private fun optIntNullable(call: PluginCall, key: String): Int? {
        val raw = call.data?.opt(key) ?: return null
        if (raw == JSONObject.NULL) return null
        return when (raw) {
            is Number -> raw.toInt()
            is String -> raw.trim().toIntOrNull()
            else -> null
        }
    }

    private fun optBool(call: PluginCall, key: String, fallback: Boolean): Boolean {
        val raw = call.data?.opt(key) ?: return fallback
        if (raw == JSONObject.NULL) return fallback
        return when (raw) {
            is Boolean -> raw
            is Number -> raw.toInt() != 0
            is String -> when (raw.trim().lowercase(Locale.ROOT)) {
                "true", "1", "yes" -> true
                "false", "0", "no" -> false
                else -> fallback
            }
            else -> fallback
        }
    }
}
