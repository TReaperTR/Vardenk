package com.butcepro.app

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject

object NotificationFeatureBridge {
    const val SUPPORTED = true
    const val FLAVOR_NAME = "full"

    fun isListenerEnabled(ctx: Context): Boolean {
        if (NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName)) {
            return true
        }
        val flat = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: return false
        val target = ComponentName(ctx, ButceProNotificationListener::class.java)
        val full = target.flattenToString()
        val shortName = target.flattenToShortString()
        return flat.split(":").any { it.equals(full, ignoreCase = true) || it.equals(shortName, ignoreCase = true) }
    }

    fun isBatteryOptimizationIgnored(ctx: Context): Boolean {
        val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
        return pm.isIgnoringBatteryOptimizations(ctx.packageName)
    }

    fun openListenerSettings(openIntent: (Intent) -> Boolean): JSObject {
        val opened = openIntent(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        return JSObject()
            .put("opened", opened)
            .put("supported", true)
    }

    fun openBatterySettings(ctx: Context, openIntent: (Intent) -> Boolean): Boolean {
        val batteryListIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        val appDetailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${ctx.packageName}")
        }
        return openIntent(batteryListIntent) || openIntent(appDetailsIntent)
    }

    fun flushQueuedNotifications(ctx: Context): JSArray {
        val pending = NotificationQueueStore.getInstance(ctx).getUndelivered()
        val items = JSArray()
        for (item in pending) {
            items.put(
                JSObject()
                    .put("id", item.id)
                    .put("packageName", item.packageName)
                    .put("bankName", item.bankName)
                    .put("payload", item.payload)
                    .put("epochMs", item.epochMs)
                    .put("dedupHash", item.dedupHash)
            )
        }
        return items
    }

    fun ackQueuedNotifications(ctx: Context, ids: List<Long>): Int {
        return NotificationQueueStore.getInstance(ctx).ackByIds(ids)
    }

    fun getPendingCount(ctx: Context): Int {
        return NotificationQueueStore.getInstance(ctx).getPendingCount()
    }

    fun simulateBankNotification(
        ctx: Context,
        payload: String,
        packageName: String,
        epochMs: Long,
        onResult: ((JSObject) -> Unit)? = null
    ): JSObject {
        val cleanPkg = packageName.trim().ifEmpty { "com.garanti.cepsubesi" }
        val bankName = ButceProNotificationListener.resolveKnownBankName(ctx, cleanPkg)
            ?: ButceProNotificationListener.inferBankFromText(payload)
        val formattedPayload = ButceProNotificationListener.formatPayload(bankName, "", payload)

        val enqueued = NotificationQueueStore.getInstance(ctx)
            .enqueue(cleanPkg, bankName, formattedPayload, epochMs)

        if (enqueued.deduplicated || enqueued.id <= 0L) {
            val res = JSObject()
                .put("ok", true)
                .put("deliveredDirectly", false)
                .put("queuedId", -1)
                .put("dedupHash", enqueued.dedupHash)
                .put("bankName", bankName)
            onResult?.invoke(res)
            return res
        }

        if (ButceProBridgeHolder.isReady()) {
            ButceProNotificationListener.dispatchToWebView(
                context = ctx,
                queuedId = enqueued.id,
                formattedPayload = formattedPayload,
                epochMs = epochMs,
                dedupHash = enqueued.dedupHash
            ) { delivered ->
                onResult?.invoke(
                    JSObject()
                        .put("ok", true)
                        .put("deliveredDirectly", delivered)
                        .put("queuedId", enqueued.id)
                        .put("dedupHash", enqueued.dedupHash)
                        .put("bankName", bankName)
                )
            }
            return JSObject()
                .put("ok", true)
                .put("deliveredDirectly", true)
                .put("queuedId", enqueued.id)
                .put("dedupHash", enqueued.dedupHash)
                .put("bankName", bankName)
        }

        val res = JSObject()
            .put("ok", true)
            .put("deliveredDirectly", false)
            .put("queuedId", enqueued.id)
            .put("dedupHash", enqueued.dedupHash)
            .put("bankName", bankName)
        onResult?.invoke(res)
        return res
    }
}
