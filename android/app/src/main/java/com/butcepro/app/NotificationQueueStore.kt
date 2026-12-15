package com.butcepro.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicLong

data class QueuedNotification(
    val id: Long,
    val packageName: String,
    val bankName: String,
    val payload: String,
    val epochMs: Long,
    val dedupHash: String,
    val delivered: Int
)

data class EnqueueResult(
    val id: Long,
    val dedupHash: String,
    val deduplicated: Boolean
)

class NotificationQueueStore private constructor(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DB_NAME, null, DB_VERSION) {

    companion object {
        private const val DB_NAME = "butcepro_notif_queue.db"
        private const val DB_VERSION = 1
        private const val TABLE_NAME = "notif_queue"
        private const val DEDUP_WINDOW_MS = 120_000L
        private const val PRUNE_AGE_MS = 300_000L

        @Volatile
        private var instance: NotificationQueueStore? = null

        fun getInstance(context: Context): NotificationQueueStore {
            return instance ?: synchronized(this) {
                instance ?: NotificationQueueStore(context.applicationContext).also { instance = it }
            }
        }

        fun computeContentHash(packageName: String, payload: String): String {
            val normalized = "${packageName.trim()}|${payload.replace(Regex("\\s+"), " ").trim()}"
            val digest = MessageDigest.getInstance("SHA-256").digest(normalized.toByteArray(Charsets.UTF_8))
            val hex = StringBuilder(digest.size * 2)
            for (b in digest) {
                val v = b.toInt() and 0xFF
                if (v < 16) hex.append('0')
                hex.append(v.toString(16))
            }
            return hex.toString().take(24)
        }
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_NAME (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                package_name TEXT NOT NULL,
                bank_name TEXT NOT NULL,
                payload TEXT NOT NULL,
                epoch_ms INTEGER NOT NULL,
                dedup_hash TEXT NOT NULL,
                delivered INTEGER DEFAULT 0
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_notif_queue_dedup ON $TABLE_NAME(package_name, epoch_ms)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_notif_queue_delivered ON $TABLE_NAME(delivered, id)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS $TABLE_NAME")
        onCreate(db)
    }

    @Synchronized
    fun enqueue(packageName: String, bankName: String, payload: String, epochMs: Long): EnqueueResult {
        val cleanPkg = packageName.trim()
        val cleanBank = bankName.trim()
        val cleanPayload = payload.replace(Regex("\\s+"), " ").trim()
        val safeEpoch = if (epochMs > 0L) epochMs else System.currentTimeMillis()
        val contentHash = computeContentHash(cleanPkg, cleanPayload)
        val bucket = safeEpoch / DEDUP_WINDOW_MS
        val dedupHash = "bp_${contentHash}_$bucket"

        val minTs = safeEpoch - DEDUP_WINDOW_MS
        val maxTs = safeEpoch + DEDUP_WINDOW_MS

        val db = writableDatabase
        db.rawQuery(
            "SELECT id, dedup_hash FROM $TABLE_NAME WHERE package_name = ? AND payload = ? AND epoch_ms BETWEEN $minTs AND $maxTs LIMIT 1",
            arrayOf(cleanPkg, cleanPayload)
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                val existingHash = cursor.getString(1) ?: dedupHash
                return EnqueueResult(id = -1L, dedupHash = existingHash, deduplicated = true)
            }
        }

        val values = ContentValues().apply {
            put("package_name", cleanPkg)
            put("bank_name", cleanBank)
            put("payload", cleanPayload)
            put("epoch_ms", safeEpoch)
            put("dedup_hash", dedupHash)
            put("delivered", 0)
        }
        val rowId = db.insert(TABLE_NAME, null, values)
        return EnqueueResult(id = rowId, dedupHash = dedupHash, deduplicated = false)
    }

    @Synchronized
    fun getUndelivered(): List<QueuedNotification> {
        val result = ArrayList<QueuedNotification>()
        val db = readableDatabase
        db.rawQuery(
            "SELECT id, package_name, bank_name, payload, epoch_ms, dedup_hash, delivered FROM $TABLE_NAME WHERE delivered = 0 ORDER BY epoch_ms ASC, id ASC",
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result.add(
                    QueuedNotification(
                        id = cursor.getLong(0),
                        packageName = cursor.getString(1) ?: "",
                        bankName = cursor.getString(2) ?: "",
                        payload = cursor.getString(3) ?: "",
                        epochMs = cursor.getLong(4),
                        dedupHash = cursor.getString(5) ?: "",
                        delivered = cursor.getInt(6)
                    )
                )
            }
        }
        return result
    }

    @Synchronized
    fun getPendingCount(): Int {
        val db = readableDatabase
        db.rawQuery("SELECT COUNT(*) FROM $TABLE_NAME WHERE delivered = 0", null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }

    @Synchronized
    fun markDelivered(id: Long): Boolean {
        if (id <= 0L) return false
        val db = writableDatabase
        val values = ContentValues().apply { put("delivered", 1) }
        val updated = db.update(TABLE_NAME, values, "id = ? AND delivered = 0", arrayOf(id.toString()))
        pruneOldDeliveredLocked(db)
        return updated > 0
    }

    @Synchronized
    fun ackByIds(ids: List<Long>): Int {
        if (ids.isEmpty()) return 0
        val db = writableDatabase
        var removed = 0
        db.beginTransaction()
        try {
            val values = ContentValues().apply { put("delivered", 1) }
            for (id in ids) {
                if (id <= 0L) continue
                removed += db.update(TABLE_NAME, values, "id = ? AND delivered = 0", arrayOf(id.toString()))
            }
            pruneOldDeliveredLocked(db)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return removed
    }

    private fun pruneOldDeliveredLocked(db: SQLiteDatabase) {
        val cutoff = System.currentTimeMillis() - PRUNE_AGE_MS
        db.delete(TABLE_NAME, "delivered = 1 AND epoch_ms < $cutoff", null)
    }
}

data class WidgetSummary(
    val month: String,
    val netWorth: Double,
    val remainingBudget: Double,
    val dailySafe: Double,
    val monthlyIncome: Double,
    val monthlyExpense: Double,
    val currency: String,
    val updatedAt: Long
)

class WidgetSummaryStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    companion object {
        private const val PREFS_NAME = "butcepro_widget_prefs"
        private const val KEY_MONTH = "month"
        private const val KEY_NET_WORTH = "netWorth"
        private const val KEY_REMAINING_BUDGET = "remainingBudget"
        private const val KEY_DAILY_SAFE = "dailySafe"
        private const val KEY_MONTHLY_INCOME = "monthlyIncome"
        private const val KEY_MONTHLY_EXPENSE = "monthlyExpense"
        private const val KEY_CURRENCY = "currency"
        private const val KEY_UPDATED_AT = "updatedAt"
    }

    fun save(summary: WidgetSummary) {
        prefs.edit()
            .putString(KEY_MONTH, summary.month)
            .putString(KEY_NET_WORTH, summary.netWorth.toString())
            .putString(KEY_REMAINING_BUDGET, summary.remainingBudget.toString())
            .putString(KEY_DAILY_SAFE, summary.dailySafe.toString())
            .putString(KEY_MONTHLY_INCOME, summary.monthlyIncome.toString())
            .putString(KEY_MONTHLY_EXPENSE, summary.monthlyExpense.toString())
            .putString(KEY_CURRENCY, summary.currency.ifBlank { "₺" })
            .putLong(KEY_UPDATED_AT, summary.updatedAt)
            .apply()
    }

    fun load(): WidgetSummary {
        return WidgetSummary(
            month = prefs.getString(KEY_MONTH, "") ?: "",
            netWorth = readDouble(KEY_NET_WORTH, 0.0),
            remainingBudget = readDouble(KEY_REMAINING_BUDGET, 0.0),
            dailySafe = readDouble(KEY_DAILY_SAFE, 0.0),
            monthlyIncome = readDouble(KEY_MONTHLY_INCOME, 0.0),
            monthlyExpense = readDouble(KEY_MONTHLY_EXPENSE, 0.0),
            currency = prefs.getString(KEY_CURRENCY, "₺")?.ifBlank { "₺" } ?: "₺",
            updatedAt = prefs.getLong(KEY_UPDATED_AT, 0L)
        )
    }

    private fun readDouble(key: String, fallback: Double): Double {
        return try {
            prefs.getString(key, null)?.toDoubleOrNull() ?: fallback
        } catch (_: ClassCastException) {
            try {
                prefs.getFloat(key, fallback.toFloat()).toDouble()
            } catch (_: Exception) {
                fallback
            }
        }
    }
}

data class PendingSharedContentEntry(
    val shareId: String,
    val payloadJson: String
)

object PendingActionStore {
    private const val PREFS_NAME = "butcepro_pending_action_prefs"
    private const val KEY_PENDING_ACTION = "pending_action"
    private const val KEY_PENDING_SHARED_CONTENT = "pending_shared_content"
    private const val SHARED_CACHE_FILE_NAME = "vardenk_pending_share.json"
    private const val MAX_SHARED_CACHE_BYTES = 512 * 1024L
    private val shareSeq = AtomicLong(0L)

    @Volatile
    private var cachedAction: String? = null

    @Volatile
    private var cachedSharedEntry: PendingSharedContentEntry? = null

    @Volatile
    private var inFlightShareId: String? = null

    private fun pendingShareFile(context: Context): File {
        return File(context.applicationContext.cacheDir, SHARED_CACHE_FILE_NAME)
    }

    private fun clearLegacySharedPref(context: Context) {
        try {
            val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            if (prefs.contains(KEY_PENDING_SHARED_CONTENT)) {
                prefs.edit().remove(KEY_PENDING_SHARED_CONTENT).apply()
            }
        } catch (_: Throwable) {
        }
    }

    private fun writePendingShareCacheFile(context: Context, payloadJson: String) {
        try {
            val target = pendingShareFile(context)
            val tmp = File(target.parentFile, "$SHARED_CACHE_FILE_NAME.tmp.${System.nanoTime()}")
            tmp.writeText(payloadJson, Charsets.UTF_8)
            if (!tmp.renameTo(target)) {
                target.writeText(payloadJson, Charsets.UTF_8)
                tmp.delete()
            }
        } catch (_: Throwable) {
        }
    }

    private fun deletePendingShareCacheFile(context: Context) {
        try {
            val file = pendingShareFile(context)
            if (file.exists()) {
                file.delete()
            }
        } catch (_: Throwable) {
        }
    }

    private fun loadPersistedSharedEntry(context: Context): PendingSharedContentEntry? {
        cachedSharedEntry?.let { return it }
        val file = pendingShareFile(context)
        if (file.isFile && file.length() in 1L..MAX_SHARED_CACHE_BYTES) {
            val text = try {
                file.readText(Charsets.UTF_8).trim().takeIf { it.isNotEmpty() }
            } catch (_: Throwable) {
                null
            }
            if (text != null) {
                val entry = PendingSharedContentEntry(
                    shareId = "disk_${file.lastModified()}_${shareSeq.incrementAndGet()}",
                    payloadJson = text
                )
                cachedSharedEntry = entry
                return entry
            }
        }
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val legacy = prefs.getString(KEY_PENDING_SHARED_CONTENT, null)?.trim()?.takeIf { it.isNotEmpty() }
        if (legacy != null) {
            clearLegacySharedPref(context)
            val entry = PendingSharedContentEntry(
                shareId = "legacy_${shareSeq.incrementAndGet()}",
                payloadJson = legacy
            )
            cachedSharedEntry = entry
            return entry
        }
        return null
    }

    @Synchronized
    fun setPendingAction(context: Context, action: String?) {
        val clean = action?.trim()?.takeIf { it.isNotEmpty() }
        cachedAction = clean
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (clean == null) {
            prefs.edit().remove(KEY_PENDING_ACTION).apply()
        } else {
            prefs.edit().putString(KEY_PENDING_ACTION, clean).apply()
        }
    }

    @Synchronized
    fun consumePendingAction(context: Context): String? {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val action = cachedAction ?: prefs.getString(KEY_PENDING_ACTION, null)
        cachedAction = null
        prefs.edit().remove(KEY_PENDING_ACTION).apply()
        return action?.trim()?.takeIf { it.isNotEmpty() }
    }

    @Synchronized
    fun peekPendingAction(context: Context): String? {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return cachedAction ?: prefs.getString(KEY_PENDING_ACTION, null)
    }

    @Synchronized
    fun setPendingSharedContent(
        context: Context,
        payloadJson: String?,
        shareId: String = "sh_${System.currentTimeMillis()}_${shareSeq.incrementAndGet()}"
    ): String? {
        val clean = payloadJson?.trim()?.takeIf { it.isNotEmpty() }
        clearLegacySharedPref(context)
        inFlightShareId = null
        if (clean == null) {
            cachedSharedEntry = null
            deletePendingShareCacheFile(context)
            return null
        }
        val entry = PendingSharedContentEntry(shareId = shareId, payloadJson = clean)
        cachedSharedEntry = entry
        writePendingShareCacheFile(context, clean)
        return shareId
    }

    @Synchronized
    fun claimPendingSharedContent(context: Context): PendingSharedContentEntry? {
        val entry = loadPersistedSharedEntry(context) ?: return null
        if (inFlightShareId == entry.shareId) return null
        inFlightShareId = entry.shareId
        return entry
    }

    @Synchronized
    fun confirmPendingSharedContent(context: Context, shareId: String) {
        if (cachedSharedEntry?.shareId == shareId) {
            cachedSharedEntry = null
            deletePendingShareCacheFile(context)
            clearLegacySharedPref(context)
        }
        if (inFlightShareId == shareId) {
            inFlightShareId = null
        }
    }

    @Synchronized
    fun releasePendingSharedContent(shareId: String) {
        if (inFlightShareId == shareId) {
            inFlightShareId = null
        }
    }

    @Synchronized
    fun consumePendingSharedContent(context: Context): String? {
        val entry = loadPersistedSharedEntry(context) ?: return null
        if (inFlightShareId == entry.shareId) {
            return null
        }
        cachedSharedEntry = null
        inFlightShareId = null
        deletePendingShareCacheFile(context)
        clearLegacySharedPref(context)
        return entry.payloadJson
    }

    @Synchronized
    fun peekPendingSharedContent(context: Context): String? {
        return loadPersistedSharedEntry(context)?.payloadJson
    }
}
