package com.butcepro.app

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

/**
 * Vardenk Yerel SQLite + WAL + FTS4 Motoru (v4.1.0).
 *
 * Tekil islemleri (profile_id dahil), B-tree indekslerini, snapshot kasasini ve
 * Turkce harf katlamali FTS4 tam metin arama indeksini `vardenk_ledger.db`
 * icinde tutar; artimli esitleme (dirtyTxIds/deletedTxIds) destekler.
 */
class VardenkSqliteStore(private val appContext: Context) :
    SQLiteOpenHelper(appContext, DB_NAME, null, DB_VERSION) {

    companion object {
        private const val DB_NAME = "vardenk_ledger.db"
        private const val DB_VERSION = 2
        private const val META_STATE_KEY = "state_json"
        private const val DEFAULT_PROFILE_ID = "personal"
    }

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        db.enableWriteAheadLogging()
        try {
            db.rawQuery("PRAGMA synchronous = NORMAL", null)?.use { cursor ->
                cursor.moveToFirst()
            }
        } catch (_: Throwable) {
        }
    }

    override fun onCreate(db: SQLiteDatabase) {
        ensureSchemaTables(db)
        ensureProfileIdColumn(db)
        ensureIndexesAndFts(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        for (step in VardenkSqlitePolicy.upgradeMigrationSteps(oldVersion)) {
            when (step) {
                "ensure_base_tables" -> ensureSchemaTables(db)
                "ensure_profile_id_column" -> ensureProfileIdColumn(db)
                "create_idx_tx_profile_year" -> {
                    ensureProfileIdColumn(db)
                }
                "ensure_indexes_and_fts" -> ensureIndexesAndFts(db)
            }
        }
    }

    private fun ensureSchemaTables(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS transactions (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL,
                year INTEGER NOT NULL,
                month_key TEXT NOT NULL,
                type TEXT NOT NULL,
                title TEXT NOT NULL,
                amount REAL NOT NULL,
                category_id TEXT NOT NULL,
                merchant_id TEXT NOT NULL,
                method TEXT NOT NULL,
                horizon TEXT NOT NULL,
                note TEXT NOT NULL,
                items_text TEXT NOT NULL,
                reviewed INTEGER NOT NULL,
                source TEXT NOT NULL,
                updated_at INTEGER NOT NULL,
                raw_json TEXT NOT NULL,
                profile_id TEXT NOT NULL DEFAULT 'personal'
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS snapshots (
                id TEXT PRIMARY KEY,
                created_at INTEGER NOT NULL,
                reason TEXT NOT NULL,
                label TEXT NOT NULL,
                tx_count INTEGER NOT NULL,
                state_json TEXT NOT NULL
            )
            """.trimIndent()
        )
    }

    private fun ensureIndexesAndFts(db: SQLiteDatabase) {
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date DESC)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_year_type ON transactions(year, type)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_month_type ON transactions(month_key, type)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_cat_year ON transactions(category_id, year)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_merchant ON transactions(merchant_id)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_profile_year ON transactions(profile_id, year)")
        db.execSQL("CREATE VIRTUAL TABLE IF NOT EXISTS transactions_fts USING fts4(tx_id, search_text)")
    }

    private fun ensureProfileIdColumn(db: SQLiteDatabase) {
        var hasProfileCol = false
        db.rawQuery("PRAGMA table_info(transactions)", null).use { cursor ->
            val nameIdx = cursor.getColumnIndex("name")
            while (cursor.moveToNext()) {
                val colName = if (nameIdx >= 0) cursor.getString(nameIdx) else cursor.getString(1)
                if ("profile_id".equals(colName, ignoreCase = true)) {
                    hasProfileCol = true
                    break
                }
            }
        }
        if (!hasProfileCol) {
            db.execSQL("ALTER TABLE transactions ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'personal'")
        }
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_profile_year ON transactions(profile_id, year)")
    }

    @Synchronized
    fun syncFromStateJson(
        stateJson: String,
        incremental: Boolean = false,
        dirtyTxIds: List<String> = emptyList(),
        deletedTxIds: List<String> = emptyList()
    ): JSObject {
        val startedNs = System.nanoTime()
        val trimmed = stateJson.trim()
        if (trimmed.isEmpty()) {
            return JSObject()
                .put("ok", false)
                .put("reason", "empty_state")
        }

        val root = JSONObject(trimmed)
        VardenkVaultSanitizer.stripSecretsFromJsonObject(root)
        val sanitizedJson = root.toString()
        val stateUpdatedAt = parseSafeLong(root.opt("_updatedAt"), System.currentTimeMillis())
        val txArray = root.optJSONArray("transactions") ?: JSONArray()
        var validIncomingCount = 0
        for (i in 0 until txArray.length()) {
            if (txArray.optJSONObject(i) != null) validIncomingCount += 1
        }

        val cleanDirtyIds = dirtyTxIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val cleanDeletedIds = deletedTxIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val db = writableDatabase
        val existingCount = queryScalarInt(db, "SELECT COUNT(*) FROM transactions", emptyArray())
        var useIncremental = VardenkSqlitePolicy.shouldUseIncrementalSync(
            incremental = incremental,
            existingCount = existingCount,
            incomingCount = validIncomingCount,
            dirtyCount = cleanDirtyIds.size,
            deletedCount = cleanDeletedIds.size
        )

        var appliedDirtyCount = 0
        var appliedDeletedCount = 0

        if (useIncremental) {
            val dirtySet = cleanDirtyIds.toHashSet()
            val matchedRows = ArrayList<TxRow>(dirtySet.size)
            val seenIds = HashSet<String>(dirtySet.size)
            if (dirtySet.isNotEmpty()) {
                for (i in 0 until txArray.length()) {
                    val obj = txArray.optJSONObject(i) ?: continue
                    val id = optCleanString(obj, "id").trim()
                    if (id.isNotEmpty() && dirtySet.contains(id)) {
                        matchedRows.add(extractTxRow(obj, i, stateUpdatedAt, seenIds))
                        if (matchedRows.size >= dirtySet.size) break
                    }
                }
            }

            val missingDirtyAsDeleted = dirtySet.filter { !seenIds.contains(it) }
            val allToDeleteIds = (cleanDeletedIds + missingDirtyAsDeleted).distinct()

            db.beginTransaction()
            try {
                if (allToDeleteIds.isNotEmpty() || matchedRows.isNotEmpty()) {
                    val delTxStmt = db.compileStatement("DELETE FROM transactions WHERE id = ?")
                    val delFtsStmt = db.compileStatement("DELETE FROM transactions_fts WHERE tx_id = ?")
                    try {
                        for (delId in allToDeleteIds) {
                            delFtsStmt.clearBindings()
                            delFtsStmt.bindString(1, delId)
                            delFtsStmt.executeUpdateDelete()

                            delTxStmt.clearBindings()
                            delTxStmt.bindString(1, delId)
                            appliedDeletedCount += delTxStmt.executeUpdateDelete()
                        }
                        for (row in matchedRows) {
                            delFtsStmt.clearBindings()
                            delFtsStmt.bindString(1, row.id)
                            delFtsStmt.executeUpdateDelete()
                        }
                    } finally {
                        delTxStmt.close()
                        delFtsStmt.close()
                    }
                }

                if (matchedRows.isNotEmpty()) {
                    val insertTx = compileInsertTxStatement(db)
                    val insertFts = db.compileStatement(
                        "INSERT INTO transactions_fts (tx_id, search_text) VALUES (?, ?)"
                    )
                    try {
                        for (row in matchedRows) {
                            bindTxInsert(insertTx, row)
                            insertTx.executeInsert()

                            insertFts.clearBindings()
                            insertFts.bindString(1, row.id)
                            insertFts.bindString(2, row.searchText)
                            insertFts.executeInsert()
                            appliedDirtyCount += 1
                        }
                    } finally {
                        insertTx.close()
                        insertFts.close()
                    }
                }

                val postCount = queryScalarInt(db, "SELECT COUNT(*) FROM transactions", emptyArray())
                if (postCount != validIncomingCount) {
                    appliedDirtyCount = rebuildTransactionsInTx(db, txArray, stateUpdatedAt)
                    appliedDeletedCount = 0
                    useIncremental = false
                }

                upsertMetaState(db, sanitizedJson, stateUpdatedAt)
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        } else {
            db.beginTransaction()
            try {
                appliedDirtyCount = rebuildTransactionsInTx(db, txArray, stateUpdatedAt)
                upsertMetaState(db, sanitizedJson, stateUpdatedAt)
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        }

        val finalTxCount = queryScalarInt(db, "SELECT COUNT(*) FROM transactions", emptyArray())
        val yearCount = queryDistinctYearCount(db, null)
        val dbBytes = getDatabaseSizeBytes()
        val elapsedMs = ((System.nanoTime() - startedNs) / 1_000_000L).coerceAtLeast(0L)

        return JSObject()
            .put("ok", true)
            .put("incremental", useIncremental)
            .put("dirtyApplied", appliedDirtyCount)
            .put("deletedApplied", appliedDeletedCount)
            .put("txCount", finalTxCount)
            .put("yearCount", yearCount)
            .put("elapsedMs", elapsedMs)
            .put("engine", "android-sqlite")
            .put("ftsMode", "fts4")
            .put("dbBytes", dbBytes)
    }

    private fun rebuildTransactionsInTx(
        db: SQLiteDatabase,
        txArray: JSONArray,
        stateUpdatedAt: Long
    ): Int {
        val parsedRows = ArrayList<TxRow>(txArray.length())
        val seenIds = HashSet<String>(txArray.length())
        for (i in 0 until txArray.length()) {
            val obj = txArray.optJSONObject(i) ?: continue
            parsedRows.add(extractTxRow(obj, i, stateUpdatedAt, seenIds))
        }
        db.delete("transactions", null, null)
        db.delete("transactions_fts", null, null)
        val insertTx = compileInsertTxStatement(db)
        val insertFts = db.compileStatement(
            "INSERT INTO transactions_fts (tx_id, search_text) VALUES (?, ?)"
        )
        try {
            for (row in parsedRows) {
                bindTxInsert(insertTx, row)
                insertTx.executeInsert()

                insertFts.clearBindings()
                insertFts.bindString(1, row.id)
                insertFts.bindString(2, row.searchText)
                insertFts.executeInsert()
            }
            return parsedRows.size
        } finally {
            insertTx.close()
            insertFts.close()
        }
    }

    @Synchronized
    fun loadStateJson(): JSObject {
        val db = readableDatabase
        var stateJson: String? = null
        var updatedAt = 0L

        db.rawQuery(
            "SELECT value, updated_at FROM meta WHERE key = ? LIMIT 1",
            arrayOf(META_STATE_KEY)
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                stateJson = cursor.getString(0)
                updatedAt = cursor.getLong(1)
            }
        }

        val txCount = queryScalarInt(db, "SELECT COUNT(*) FROM transactions", emptyArray())

        return if (!stateJson.isNullOrBlank()) {
            JSObject()
                .put("ok", true)
                .put("stateJson", stateJson)
                .put("updatedAt", updatedAt)
                .put("txCount", txCount)
        } else {
            JSObject()
                .put("ok", false)
                .put("reason", "empty")
                .put("txCount", txCount)
        }
    }

    @Synchronized
    fun searchTransactions(
        query: String? = null,
        year: Int? = null,
        monthKey: String? = null,
        type: String? = null,
        categoryId: String? = null,
        merchantId: String? = null,
        method: String? = null,
        onlyUnreviewed: Boolean? = null,
        onlyWithItems: Boolean? = null,
        sort: String? = "date-desc",
        limit: Int? = 200,
        offset: Int? = 0,
        profileId: String? = null
    ): JSObject {
        val startedNs = System.nanoTime()
        val db = readableDatabase

        val ftsQuery = VardenkVaultSanitizer.buildFtsMatchQuery(query)
        val hasRawQuery = !query.isNullOrBlank()
        if (hasRawQuery && ftsQuery == null) {
            return emptySearchResult(System.nanoTime() - startedNs)
        }

        val fromClause = "FROM transactions t"

        val whereParts = ArrayList<String>()
        val whereArgs = ArrayList<String>()

        if (ftsQuery != null) {
            whereParts.add(VardenkSqlitePolicy.FTS_SUBQUERY_WHERE_CLAUSE)
            whereArgs.add(ftsQuery)
        }
        val cleanProfile = normalizeProfileFilter(profileId)
        if (cleanProfile != null) {
            whereParts.add("t.profile_id = ?")
            whereArgs.add(cleanProfile)
        }
        if (year != null && year > 0) {
            whereParts.add("t.year = ?")
            whereArgs.add(year.toString())
        }
        if (!monthKey.isNullOrBlank() && monthKey != "all") {
            whereParts.add("t.month_key = ?")
            whereArgs.add(monthKey.trim())
        }
        if (!type.isNullOrBlank() && type != "all") {
            whereParts.add("t.type = ?")
            whereArgs.add(type.trim())
        }
        if (!categoryId.isNullOrBlank() && categoryId != "all") {
            whereParts.add("t.category_id = ?")
            whereArgs.add(categoryId.trim())
        }
        if (!merchantId.isNullOrBlank() && merchantId != "all") {
            whereParts.add("t.merchant_id = ?")
            whereArgs.add(merchantId.trim())
        }
        if (!method.isNullOrBlank() && method != "all") {
            whereParts.add("t.method = ?")
            whereArgs.add(method.trim())
        }
        if (onlyUnreviewed == true) {
            whereParts.add("t.reviewed = 0")
        }
        if (onlyWithItems == true) {
            whereParts.add("t.items_text != ''")
        }

        val whereSql = if (whereParts.isEmpty()) "" else "WHERE " + whereParts.joinToString(" AND ")
        val whereArray = whereArgs.toTypedArray()

        var totalCount = 0
        var totalIncome = 0.0
        var totalExpense = 0.0

        val aggSql = """
            SELECT
                COUNT(*),
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)
            $fromClause
            $whereSql
        """.trimIndent()

        db.rawQuery(aggSql, whereArray).use { cursor ->
            if (cursor.moveToFirst()) {
                totalCount = cursor.getInt(0)
                totalIncome = cursor.getDouble(1)
                totalExpense = cursor.getDouble(2)
            }
        }

        val orderBy = when (sort) {
            "date-asc" -> "ORDER BY t.date ASC, t.updated_at ASC"
            "amount-desc" -> "ORDER BY t.amount DESC, t.date DESC"
            "amount-asc" -> "ORDER BY t.amount ASC, t.date DESC"
            else -> "ORDER BY t.date DESC, t.updated_at DESC"
        }

        val safeLimit = (limit ?: 200).coerceIn(1, 5000)
        val safeOffset = (offset ?: 0).coerceAtLeast(0)
        val pageArgs = ArrayList<String>(whereArgs.size + 2)
        pageArgs.addAll(whereArgs)
        pageArgs.add(safeLimit.toString())
        pageArgs.add(safeOffset.toString())

        val ids = JSArray()
        val idsSql = "SELECT t.id $fromClause $whereSql $orderBy LIMIT ? OFFSET ?"
        db.rawQuery(idsSql, pageArgs.toTypedArray()).use { cursor ->
            while (cursor.moveToNext()) {
                ids.put(cursor.getString(0) ?: "")
            }
        }

        val elapsedMs = ((System.nanoTime() - startedNs) / 1_000_000L).coerceAtLeast(0L)
        return JSObject()
            .put("ok", true)
            .put("ids", ids)
            .put("totalCount", totalCount)
            .put("totalIncome", totalIncome)
            .put("totalExpense", totalExpense)
            .put("elapsedMs", elapsedMs)
            .put("engine", "android-sqlite")
            .put("ftsMode", "fts4")
    }

    @Synchronized
    fun getMultiYearAnalytics(year: Int? = null, profileId: String? = null): JSObject {
        val startedNs = System.nanoTime()
        val db = readableDatabase
        val cleanProfile = normalizeProfileFilter(profileId)
        val profileArgs = if (cleanProfile != null) arrayOf(cleanProfile) else emptyArray()
        val profileWhere = if (cleanProfile != null) "WHERE profile_id = ?" else ""

        var txCount = 0
        var totalIncome = 0.0
        var totalExpense = 0.0
        var firstDate = ""
        var lastDate = ""

        db.rawQuery(
            """
            SELECT
                COUNT(*),
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0),
                COALESCE(MIN(NULLIF(date, '')), ''),
                COALESCE(MAX(NULLIF(date, '')), '')
            FROM transactions
            $profileWhere
            """.trimIndent(),
            profileArgs
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                txCount = cursor.getInt(0)
                totalIncome = cursor.getDouble(1)
                totalExpense = cursor.getDouble(2)
                firstDate = cursor.getString(3) ?: ""
                lastDate = cursor.getString(4) ?: ""
            }
        }

        val yearCount = queryDistinctYearCount(db, cleanProfile)

        var firstYear = 0
        val yearly = JSArray()
        val yearlyWhere = if (cleanProfile != null) "WHERE year > 0 AND profile_id = ?" else "WHERE year > 0"
        db.rawQuery(
            """
            SELECT
                year,
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0),
                COUNT(*)
            FROM transactions
            $yearlyWhere
            GROUP BY year
            ORDER BY year DESC
            """.trimIndent(),
            profileArgs
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val rowYear = cursor.getInt(0)
                if (firstYear == 0) firstYear = rowYear
                val inc = cursor.getDouble(1)
                val exp = cursor.getDouble(2)
                val cnt = cursor.getInt(3)
                yearly.put(
                    JSObject()
                        .put("year", rowYear)
                        .put("income", inc)
                        .put("expense", exp)
                        .put("net", inc - exp)
                        .put("txCount", cnt)
                        .put("count", cnt)
                )
            }
        }

        val targetYear = if (year != null && year > 0) year else firstYear
        val monthConds = ArrayList<String>().apply {
            add("month_key != ''")
            if (targetYear > 0) add("year = ?")
            if (cleanProfile != null) add("profile_id = ?")
        }
        val monthArgsList = ArrayList<String>().apply {
            if (targetYear > 0) add(targetYear.toString())
            if (cleanProfile != null) add(cleanProfile)
        }

        val monthly = JSArray()
        db.rawQuery(
            """
            SELECT
                month_key,
                year,
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0),
                COUNT(*)
            FROM transactions
            WHERE ${monthConds.joinToString(" AND ")}
            GROUP BY month_key, year
            ORDER BY month_key ASC
            """.trimIndent(),
            monthArgsList.toTypedArray()
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val inc = cursor.getDouble(2)
                val exp = cursor.getDouble(3)
                val cnt = cursor.getInt(4)
                monthly.put(
                    JSObject()
                        .put("monthKey", cursor.getString(0) ?: "")
                        .put("year", cursor.getInt(1))
                        .put("income", inc)
                        .put("expense", exp)
                        .put("net", inc - exp)
                        .put("txCount", cnt)
                        .put("count", cnt)
                )
            }
        }

        val scopedArgsList = ArrayList<String>().apply {
            if (year != null && year > 0) add(year.toString())
            if (cleanProfile != null) add(cleanProfile)
        }
        val scopedArgs = scopedArgsList.toTypedArray()

        val catConds = ArrayList<String>().apply {
            add("type = 'expense'")
            add("category_id != ''")
            if (year != null && year > 0) add("year = ?")
            if (cleanProfile != null) add("profile_id = ?")
        }
        val topCategories = JSArray()
        db.rawQuery(
            """
            SELECT
                category_id,
                COALESCE(SUM(amount), 0) AS total,
                COUNT(*)
            FROM transactions
            WHERE ${catConds.joinToString(" AND ")}
            GROUP BY category_id
            ORDER BY total DESC
            LIMIT 12
            """.trimIndent(),
            scopedArgs
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val totalAmt = cursor.getDouble(1)
                val cnt = cursor.getInt(2)
                topCategories.put(
                    JSObject()
                        .put("categoryId", cursor.getString(0) ?: "")
                        .put("txCount", cnt)
                        .put("count", cnt)
                        .put("totalAmount", totalAmt)
                        .put("amount", totalAmt)
                )
            }
        }

        val merchConds = ArrayList<String>().apply {
            add("type = 'expense'")
            add("merchant_id != ''")
            if (year != null && year > 0) add("year = ?")
            if (cleanProfile != null) add("profile_id = ?")
        }
        val topMerchants = JSArray()
        db.rawQuery(
            """
            SELECT
                merchant_id,
                COALESCE(SUM(amount), 0) AS total,
                COUNT(*)
            FROM transactions
            WHERE ${merchConds.joinToString(" AND ")}
            GROUP BY merchant_id
            ORDER BY total DESC
            LIMIT 12
            """.trimIndent(),
            scopedArgs
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val totalAmt = cursor.getDouble(1)
                val cnt = cursor.getInt(2)
                topMerchants.put(
                    JSObject()
                        .put("merchantId", cursor.getString(0) ?: "")
                        .put("txCount", cnt)
                        .put("count", cnt)
                        .put("totalAmount", totalAmt)
                        .put("amount", totalAmt)
                )
            }
        }

        val elapsedMs = ((System.nanoTime() - startedNs) / 1_000_000L).coerceAtLeast(0L)
        return JSObject()
            .put("ok", true)
            .put("profileId", cleanProfile ?: "all")
            .put("targetYear", targetYear)
            .put("yearly", yearly)
            .put("monthly", monthly)
            .put("topCategories", topCategories)
            .put("topMerchants", topMerchants)
            .put("txCount", txCount)
            .put("yearCount", yearCount)
            .put("totalIncome", totalIncome)
            .put("totalExpense", totalExpense)
            .put("firstDate", firstDate)
            .put("lastDate", lastDate)
            .put("elapsedMs", elapsedMs)
            .put("engine", "android-sqlite")
            .put("ftsMode", "fts4")
    }

    @Synchronized
    fun getStats(): JSObject {
        val db = readableDatabase
        var journalMode = "wal"
        try {
            db.rawQuery("PRAGMA journal_mode", null).use { cursor ->
                if (cursor.moveToFirst()) {
                    val mode = cursor.getString(0)?.lowercase(Locale.ROOT)?.trim()
                    if (!mode.isNullOrBlank()) {
                        journalMode = mode
                    }
                }
            }
        } catch (_: Throwable) {
        }

        val txCount = queryScalarInt(db, "SELECT COUNT(*) FROM transactions", emptyArray())
        val yearCount = queryDistinctYearCount(db, null)
        val snapshotCount = queryScalarInt(db, "SELECT COUNT(*) FROM snapshots", emptyArray())
        val dbBytes = getDatabaseSizeBytes()

        return JSObject()
            .put("ok", true)
            .put("available", true)
            .put("engine", "android-sqlite")
            .put("ftsMode", "fts4")
            .put("journalMode", journalMode)
            .put("dbBytes", dbBytes)
            .put("txCount", txCount)
            .put("yearCount", yearCount)
            .put("snapshotCount", snapshotCount)
    }

    private fun compileInsertTxStatement(db: SQLiteDatabase) = db.compileStatement(
        """
        INSERT OR REPLACE INTO transactions (
            id, date, year, month_key, type, title, amount,
            category_id, merchant_id, method, horizon, note,
            items_text, reviewed, source, updated_at, raw_json, profile_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """.trimIndent()
    )

    private fun bindTxInsert(stmt: android.database.sqlite.SQLiteStatement, row: TxRow) {
        stmt.clearBindings()
        stmt.bindString(1, row.id)
        stmt.bindString(2, row.date)
        stmt.bindLong(3, row.year.toLong())
        stmt.bindString(4, row.monthKey)
        stmt.bindString(5, row.type)
        stmt.bindString(6, row.title)
        stmt.bindDouble(7, row.amount)
        stmt.bindString(8, row.categoryId)
        stmt.bindString(9, row.merchantId)
        stmt.bindString(10, row.method)
        stmt.bindString(11, row.horizon)
        stmt.bindString(12, row.note)
        stmt.bindString(13, row.itemsText)
        stmt.bindLong(14, if (row.reviewed) 1L else 0L)
        stmt.bindString(15, row.source)
        stmt.bindLong(16, row.updatedAt)
        stmt.bindString(17, row.rawJson)
        stmt.bindString(18, row.profileId)
    }

    private fun upsertMetaState(db: SQLiteDatabase, sanitizedJson: String, stateUpdatedAt: Long) {
        val upsertMeta = db.compileStatement(
            "INSERT OR REPLACE INTO meta (key, value, updated_at) VALUES (?, ?, ?)"
        )
        try {
            upsertMeta.bindString(1, META_STATE_KEY)
            upsertMeta.bindString(2, sanitizedJson)
            upsertMeta.bindLong(3, stateUpdatedAt)
            upsertMeta.executeInsert()
        } finally {
            upsertMeta.close()
        }
    }

    private fun normalizeProfileFilter(profileId: String?): String? {
        val clean = profileId?.trim()
        if (clean.isNullOrEmpty() || clean == "all") return null
        return clean
    }

    private fun emptySearchResult(elapsedNs: Long): JSObject {
        val elapsedMs = (elapsedNs / 1_000_000L).coerceAtLeast(0L)
        return JSObject()
            .put("ok", true)
            .put("ids", JSArray())
            .put("totalCount", 0)
            .put("totalIncome", 0.0)
            .put("totalExpense", 0.0)
            .put("elapsedMs", elapsedMs)
            .put("engine", "android-sqlite")
            .put("ftsMode", "fts4")
    }

    private fun queryDistinctYearCount(db: SQLiteDatabase, profileId: String?): Int {
        return if (profileId != null) {
            queryScalarInt(
                db,
                "SELECT COUNT(DISTINCT year) FROM transactions WHERE year > 0 AND profile_id = ?",
                arrayOf(profileId)
            )
        } else {
            queryScalarInt(
                db,
                "SELECT COUNT(DISTINCT year) FROM transactions WHERE year > 0",
                emptyArray()
            )
        }
    }

    private fun queryScalarInt(db: SQLiteDatabase, sql: String, args: Array<String>): Int {
        db.rawQuery(sql, args).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }

    private fun getDatabaseSizeBytes(): Long {
        val mainFile = appContext.getDatabasePath(DB_NAME) ?: return 0L
        var total = if (mainFile.exists()) mainFile.length() else 0L
        val walFile = File(mainFile.path + "-wal")
        if (walFile.exists()) total += walFile.length()
        val shmFile = File(mainFile.path + "-shm")
        if (shmFile.exists()) total += shmFile.length()
        return total
    }

    private fun extractTxRow(
        obj: JSONObject,
        index: Int,
        stateUpdatedAt: Long,
        seenIds: MutableSet<String>
    ): TxRow {
        val rawDate = optCleanString(obj, "date").trim()
        val date = if (rawDate.length >= 10) rawDate.substring(0, 10) else rawDate
        val year = parseYear(date, obj.opt("year"))
        val monthKey = if (date.length >= 7 && date[4] == '-') date.substring(0, 7) else ""

        var id = optCleanString(obj, "id").trim()
        if (id.isEmpty()) {
            id = "tx_${index}_$date"
        }
        while (!seenIds.add(id)) {
            id = "${id}_$index"
        }

        val type = optCleanString(obj, "type", "expense").trim().ifEmpty { "expense" }
        val title = optCleanString(obj, "title")
        val amount = parseSafeDouble(obj.opt("amount"))
        val categoryId = optCleanString(obj, "categoryId").ifBlank { optCleanString(obj, "category") }
        val merchantId = optCleanString(obj, "merchantId").ifBlank { optCleanString(obj, "merchant") }
        val method = optCleanString(obj, "method").ifBlank { optCleanString(obj, "paymentMethod") }
        val horizon = optCleanString(obj, "horizon")
        val note = optCleanString(obj, "note")
        val itemsText = extractItemsText(obj.optJSONArray("items"))
        val reviewed = obj.optBoolean("reviewed", false)
        val source = optCleanString(obj, "source")
        val profileId = optCleanString(obj, "profileId").trim().ifEmpty { DEFAULT_PROFILE_ID }
        val rawItemUpdatedAt = obj.opt("_itemUpdatedAt").takeIf { it != null && it != JSONObject.NULL }
            ?: obj.opt("updatedAt")
        val updatedAt = parseSafeLong(rawItemUpdatedAt, stateUpdatedAt)
        val searchText = VardenkVaultSanitizer.foldTurkishForFts(
            "$title $note $itemsText $categoryId $merchantId $method $horizon $source $date"
        )

        return TxRow(
            id = id,
            date = date,
            year = year,
            monthKey = monthKey,
            type = type,
            title = title,
            amount = amount,
            categoryId = categoryId,
            merchantId = merchantId,
            method = method,
            horizon = horizon,
            note = note,
            itemsText = itemsText,
            reviewed = reviewed,
            source = source,
            updatedAt = updatedAt,
            rawJson = obj.toString(),
            searchText = searchText,
            profileId = profileId
        )
    }

    private fun extractItemsText(items: JSONArray?): String {
        if (items == null || items.length() == 0) return ""
        val sb = StringBuilder()
        for (i in 0 until items.length()) {
            when (val el = items.opt(i)) {
                is JSONObject -> {
                    appendNonBlank(sb, optCleanString(el, "name"))
                    appendNonBlank(sb, optCleanString(el, "title"))
                    appendNonBlank(sb, optCleanString(el, "brand"))
                    appendNonBlank(sb, optCleanString(el, "merchant"))
                    appendNonBlank(sb, optCleanString(el, "category"))
                    appendNonBlank(sb, optCleanString(el, "note"))
                }
                is String -> appendNonBlank(sb, el)
            }
        }
        return sb.toString().trim()
    }

    private fun optCleanString(obj: JSONObject, key: String, fallback: String = ""): String {
        if (obj.isNull(key)) return fallback
        return obj.optString(key, fallback)
    }

    private fun appendNonBlank(sb: StringBuilder, text: String) {
        val trimmed = text.trim()
        if (trimmed.isNotEmpty()) {
            if (sb.isNotEmpty()) sb.append(' ')
            sb.append(trimmed)
        }
    }

    private fun parseYear(date: String, fallbackObj: Any?): Int {
        if (date.length >= 4) {
            date.substring(0, 4).toIntOrNull()?.let { y ->
                if (y in 1970..2150) return y
            }
        }
        if (fallbackObj is Number) {
            val y = fallbackObj.toInt()
            if (y in 1970..2150) return y
        }
        return 0
    }

    private fun parseSafeDouble(raw: Any?): Double {
        val d = when (raw) {
            is Number -> raw.toDouble()
            is String -> raw.toDoubleOrNull() ?: 0.0
            else -> 0.0
        }
        return if (!d.isNaN() && !d.isInfinite()) d else 0.0
    }

    private fun parseSafeLong(raw: Any?, fallback: Long): Long {
        return when (raw) {
            is Number -> raw.toLong()
            is String -> raw.toLongOrNull() ?: fallback
            else -> fallback
        }
    }

    private data class TxRow(
        val id: String,
        val date: String,
        val year: Int,
        val monthKey: String,
        val type: String,
        val title: String,
        val amount: Double,
        val categoryId: String,
        val merchantId: String,
        val method: String,
        val horizon: String,
        val note: String,
        val itemsText: String,
        val reviewed: Boolean,
        val source: String,
        val updatedAt: Long,
        val rawJson: String,
        val searchText: String,
        val profileId: String
    )
}
