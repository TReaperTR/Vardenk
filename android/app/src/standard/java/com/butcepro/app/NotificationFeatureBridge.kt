package com.butcepro.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import org.json.JSONObject

object NotificationFeatureBridge {
    const val SUPPORTED = false
    const val FLAVOR_NAME = "standard"

    fun isListenerEnabled(ctx: Context): Boolean = false

    fun isBatteryOptimizationIgnored(ctx: Context): Boolean = false

    fun openListenerSettings(openIntent: (Intent) -> Boolean): JSObject {
        return JSObject()
            .put("opened", false)
            .put("supported", false)
            .put("reason", "sideload_safe_variant")
    }

    fun openBatterySettings(ctx: Context, openIntent: (Intent) -> Boolean): Boolean {
        val appDetailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${ctx.packageName}")
        }
        return openIntent(appDetailsIntent)
    }

    fun flushQueuedNotifications(ctx: Context): JSArray = JSArray()

    fun ackQueuedNotifications(ctx: Context, ids: List<Long>): Int = 0

    fun getPendingCount(ctx: Context): Int = 0

    fun simulateBankNotification(
        ctx: Context,
        payload: String,
        packageName: String,
        epochMs: Long,
        onResult: ((JSObject) -> Unit)? = null
    ): JSObject {
        val cleanPayload = payload.replace(Regex("\\s+"), " ").trim()
        val hashHex = (cleanPayload.hashCode().toLong() and 0xFFFFFFFFL).toString(16)
        val dedupHash = "std_test_${epochMs}_$hashHex"

        if (ButceProBridgeHolder.isReady()) {
            val js = "window.ButceProNativeBridge && window.ButceProNativeBridge.receiveNotification(" +
                JSONObject.quote(cleanPayload) + "," +
                epochMs + "," +
                JSONObject.quote(dedupHash) + ")"
            ButceProBridgeHolder.evaluateJavascript(js) { rawResult ->
                val ok = !rawResult.isNullOrBlank() &&
                    rawResult != "null" &&
                    rawResult != "undefined" &&
                    try {
                        JSONObject(rawResult).optBoolean("ok", false)
                    } catch (_: Exception) {
                        rawResult.contains("\"ok\":true") || rawResult.contains("\"ok\": true")
                    }
                onResult?.invoke(
                    JSObject()
                        .put("ok", true)
                        .put("queuedId", 0)
                        .put("deliveredDirectly", ok)
                        .put("dedupHash", dedupHash)
                        .put("bankName", "Test")
                )
            }
            return JSObject()
                .put("ok", true)
                .put("queuedId", 0)
                .put("deliveredDirectly", true)
                .put("dedupHash", dedupHash)
                .put("bankName", "Test")
        }

        val res = JSObject()
            .put("ok", true)
            .put("queuedId", 0)
            .put("deliveredDirectly", false)
            .put("dedupHash", dedupHash)
            .put("bankName", "Test")
        onResult?.invoke(res)
        return res
    }
}
