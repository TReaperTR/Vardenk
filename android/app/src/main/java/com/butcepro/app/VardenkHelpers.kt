package com.butcepro.app

import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs
import kotlin.math.round

/**
 * Ortak Turkce FTS katlama, gizli alan temizleme, yedek budama, arka plan push
 * guvenlik kapisi ve dekont cozumleme yardimcilari. Saf Kotlin mantigi hem
 * Android calisma zamaninda hem de JVM JUnit birim testlerinde paylasilir.
 */
object VardenkVaultSanitizer {
    val SECRET_KEYS: Set<String> = setOf(
        "token",
        "githubToken",
        "syncToken",
        "syncConfig",
        "pinCode",
        "pinSalt",
        "pinIter",
        "passphrase",
        "e2eePassphrase",
        "recoveryKey",
        "relayKey",
        "syncKey",
        "relayToken"
    )
    private val NON_ALNUM_REGEX = Regex("[^a-z0-9]+")
    private val DIACRITIC_REGEX = Regex("\\p{M}+")

    fun foldTurkishForFts(input: String?): String {
        if (input.isNullOrBlank()) return ""
        val mapped = StringBuilder(input.length)
        for (ch in input) {
            when (ch) {
                'ç', 'Ç' -> mapped.append('c')
                'ğ', 'Ğ' -> mapped.append('g')
                'ı', 'İ', 'I' -> mapped.append('i')
                'ö', 'Ö' -> mapped.append('o')
                'ş', 'Ş' -> mapped.append('s')
                'ü', 'Ü' -> mapped.append('u')
                'â', 'Â' -> mapped.append('a')
                'î', 'Î' -> mapped.append('i')
                'û', 'Û' -> mapped.append('u')
                else -> mapped.append(ch)
            }
        }
        val normalized = Normalizer.normalize(mapped.toString(), Normalizer.Form.NFD)
        val ascii = DIACRITIC_REGEX.replace(normalized, "").lowercase(Locale.ROOT)
        return NON_ALNUM_REGEX.replace(ascii, " ").trim()
    }

    fun buildFtsMatchQuery(rawQuery: String?): String? {
        val folded = foldTurkishForFts(rawQuery)
        if (folded.isEmpty()) return null
        val tokens = folded.split(' ')
            .filter { it.isNotEmpty() }
            .take(8)
        if (tokens.isEmpty()) return null
        return tokens.joinToString(" ") { "$it*" }
    }

    fun stripSecretsFromJsonObject(obj: JSONObject) {
        val keys = ArrayList<String>()
        val iter = obj.keys()
        while (iter.hasNext()) {
            keys.add(iter.next())
        }
        for (key in keys) {
            if (SECRET_KEYS.contains(key)) {
                obj.remove(key)
            } else {
                when (val child = obj.opt(key)) {
                    is JSONObject -> stripSecretsFromJsonObject(child)
                    is JSONArray -> stripSecretsFromJsonArray(child)
                }
            }
        }
    }

    fun stripSecretsFromJsonArray(arr: JSONArray) {
        for (i in 0 until arr.length()) {
            when (val el = arr.opt(i)) {
                is JSONObject -> stripSecretsFromJsonObject(el)
                is JSONArray -> stripSecretsFromJsonArray(el)
            }
        }
    }

    /**
     * org.json bagimliligi olmadan ham JSON metnindeki gizli anahtarlari her derinlikte siler.
     */
    fun stripSecretsFromRawJson(rawJson: String): String {
        val trimmed = rawJson.trim()
        if (trimmed.isEmpty()) return rawJson
        val parser = RawJsonSecretStripper(trimmed, SECRET_KEYS)
        return parser.strip()
    }
}

data class BackgroundPushDecision(
    val allowed: Boolean,
    val reason: String,
    val resolvedToken: String = ""
)

object BackgroundPushPolicy {
    val SECURE_TOKEN_KEY_PRIORITY: List<String> = listOf(
        "sync_github_token",
        "githubToken",
        "github_token",
        "syncToken",
        "token",
        "butcepro_github_token",
        "pat"
    )

    fun isE2eeActive(
        e2eeConfEnabled: Boolean,
        e2eeConfLocked: Boolean,
        legacyE2eeFlag: Boolean,
        syncE2eeFlag: Boolean,
        payloadFormat: String?
    ): Boolean {
        return e2eeConfEnabled ||
            e2eeConfLocked ||
            legacyE2eeFlag ||
            syncE2eeFlag ||
            payloadFormat?.trim() == "vardenk-e2ee-v1"
    }

    fun canExecutePlaintextPush(
        autoSync: Boolean,
        pendingPush: Boolean,
        e2eeActive: Boolean,
        gistId: String?,
        tokenFromSyncConfig: String?,
        tokenFromSecureStore: String?,
        payloadBytes: Int,
        minKeepaliveThresholdBytes: Int = 60_000
    ): BackgroundPushDecision {
        if (!autoSync) return BackgroundPushDecision(false, "auto_sync_disabled")
        if (!pendingPush) return BackgroundPushDecision(false, "nothing_pending")
        if (e2eeActive) return BackgroundPushDecision(false, "e2ee_active_plaintext_blocked")
        if (gistId.isNullOrBlank()) return BackgroundPushDecision(false, "missing_gist_id")
        val resolved = tokenFromSyncConfig?.trim()?.takeIf { it.isNotEmpty() }
            ?: tokenFromSecureStore?.trim()?.takeIf { it.isNotEmpty() }
            ?: return BackgroundPushDecision(false, "missing_token")
        if (payloadBytes < minKeepaliveThresholdBytes) {
            return BackgroundPushDecision(false, "below_keepalive_threshold")
        }
        return BackgroundPushDecision(true, "ok", resolved)
    }
}

private class RawJsonSecretStripper(
    private val src: String,
    private val secretKeys: Set<String>
) {
    private var idx = 0

    fun strip(): String {
        val out = StringBuilder(src.length)
        skipWs()
        if (idx >= src.length) return src
        if (!copyValue(out)) return src
        return out.toString()
    }

    private fun skipWs() {
        while (idx < src.length && src[idx].isWhitespace()) idx++
    }

    private fun copyValue(out: StringBuilder): Boolean {
        skipWs()
        if (idx >= src.length) return false
        return when (src[idx]) {
            '{' -> copyObject(out)
            '[' -> copyArray(out)
            '"' -> copyStringToken(out)
            else -> copyLiteralToken(out)
        }
    }

    private fun copyObject(out: StringBuilder): Boolean {
        if (idx >= src.length || src[idx] != '{') return false
        idx++
        out.append('{')
        skipWs()
        if (idx < src.length && src[idx] == '}') {
            idx++
            out.append('}')
            return true
        }
        var wroteAny = false
        while (idx < src.length) {
            skipWs()
            if (idx >= src.length || src[idx] != '"') return false
            val keyStart = idx
            val decodedKey = readDecodedString() ?: return false
            val keyRaw = src.substring(keyStart, idx)
            skipWs()
            if (idx >= src.length || src[idx] != ':') return false
            idx++
            skipWs()
            if (secretKeys.contains(decodedKey)) {
                if (!skipValue()) return false
            } else {
                if (wroteAny) out.append(',')
                out.append(keyRaw).append(':')
                if (!copyValue(out)) return false
                wroteAny = true
            }
            skipWs()
            if (idx < src.length && src[idx] == ',') {
                idx++
                continue
            }
            if (idx < src.length && src[idx] == '}') {
                idx++
                out.append('}')
                return true
            }
            return false
        }
        return false
    }

    private fun copyArray(out: StringBuilder): Boolean {
        if (idx >= src.length || src[idx] != '[') return false
        idx++
        out.append('[')
        skipWs()
        if (idx < src.length && src[idx] == ']') {
            idx++
            out.append(']')
            return true
        }
        var first = true
        while (idx < src.length) {
            if (!first) out.append(',')
            if (!copyValue(out)) return false
            first = false
            skipWs()
            if (idx < src.length && src[idx] == ',') {
                idx++
                continue
            }
            if (idx < src.length && src[idx] == ']') {
                idx++
                out.append(']')
                return true
            }
            return false
        }
        return false
    }

    private fun skipValue(): Boolean {
        skipWs()
        if (idx >= src.length) return false
        return when (src[idx]) {
            '{' -> copyObject(StringBuilder())
            '[' -> copyArray(StringBuilder())
            '"' -> readDecodedString() != null
            else -> skipLiteralToken()
        }
    }

    private fun copyStringToken(out: StringBuilder): Boolean {
        val start = idx
        if (readDecodedString() == null) return false
        out.append(src, start, idx)
        return true
    }

    private fun readDecodedString(): String? {
        if (idx >= src.length || src[idx] != '"') return null
        idx++
        val sb = StringBuilder()
        while (idx < src.length) {
            val ch = src[idx++]
            if (ch == '"') return sb.toString()
            if (ch == '\\') {
                if (idx >= src.length) return null
                when (val esc = src[idx++]) {
                    '"', '\\', '/' -> sb.append(esc)
                    'b' -> sb.append('\b')
                    'f' -> sb.append('\u000C')
                    'n' -> sb.append('\n')
                    'r' -> sb.append('\r')
                    't' -> sb.append('\t')
                    'u' -> {
                        if (idx + 4 > src.length) return null
                        val code = src.substring(idx, idx + 4).toIntOrNull(16) ?: return null
                        sb.append(code.toChar())
                        idx += 4
                    }
                    else -> return null
                }
            } else {
                sb.append(ch)
            }
        }
        return null
    }

    private fun copyLiteralToken(out: StringBuilder): Boolean {
        val start = idx
        if (!skipLiteralToken()) return false
        out.append(src, start, idx)
        return true
    }

    private fun skipLiteralToken(): Boolean {
        val start = idx
        while (idx < src.length) {
            val ch = src[idx]
            if (ch == ',' || ch == '}' || ch == ']' || ch.isWhitespace()) break
            idx++
        }
        return idx > start
    }
}

enum class VaultBucket {
    LATEST,
    DAILY_OR_AUTO,
    PRE_RESET,
    OTHER
}

data class VaultFileEntry(
    val name: String,
    val sortKey: Long,
    val id: Long = 0L
)

object VardenkVaultPruner {
    private val LATEST_REGEX = Regex("""^vardenk-latest(?:\s*\(\d+\))?\.json$""", RegexOption.IGNORE_CASE)
    private val PRE_RESET_REGEX = Regex("""^vardenk-pre-reset-.*\.json$""", RegexOption.IGNORE_CASE)
    private val DAILY_OR_AUTO_REGEX = Regex(
        """^vardenk-(?:\d{4}-\d{2}-\d{2}(?:-\d{8}-\d{6})?|auto-\d{8}-\d{6})(?:\s*\(\d+\))?\.json$""",
        RegexOption.IGNORE_CASE
    )
    private val STAMP_EXTRACT_REGEX = Regex("""(\d{8})-(\d{6})""")
    private val DATE_EXTRACT_REGEX = Regex("""(\d{4})-(\d{2})-(\d{2})""")

    fun classifyVaultFile(fileName: String): VaultBucket {
        val clean = fileName.trim()
        return when {
            LATEST_REGEX.matches(clean) -> VaultBucket.LATEST
            PRE_RESET_REGEX.matches(clean) -> VaultBucket.PRE_RESET
            DAILY_OR_AUTO_REGEX.matches(clean) -> VaultBucket.DAILY_OR_AUTO
            else -> VaultBucket.OTHER
        }
    }

    fun extractChronoStamp(fileName: String): String {
        val stamp = STAMP_EXTRACT_REGEX.find(fileName)
        if (stamp != null) {
            return stamp.groupValues[1] + stamp.groupValues[2]
        }
        val date = DATE_EXTRACT_REGEX.find(fileName)
        if (date != null) {
            return date.groupValues[1] + date.groupValues[2] + date.groupValues[3] + "000000"
        }
        return ""
    }

    fun selectFilesToPrune(
        entries: List<VaultFileEntry>,
        maxDaily: Int = 14,
        maxPreReset: Int = 5
    ): List<VaultFileEntry> {
        val toPrune = ArrayList<VaultFileEntry>()
        val latestList = ArrayList<VaultFileEntry>()
        val dailyList = ArrayList<VaultFileEntry>()
        val preResetList = ArrayList<VaultFileEntry>()

        for (entry in entries) {
            when (classifyVaultFile(entry.name)) {
                VaultBucket.LATEST -> latestList.add(entry)
                VaultBucket.DAILY_OR_AUTO -> dailyList.add(entry)
                VaultBucket.PRE_RESET -> preResetList.add(entry)
                VaultBucket.OTHER -> Unit
            }
        }

        if (latestList.size > 1) {
            val sortedLatest = latestList.sortedWith(
                compareByDescending<VaultFileEntry> { it.name.equals("vardenk-latest.json", ignoreCase = true) }
                    .thenByDescending { it.sortKey }
                    .thenByDescending { it.id }
            )
            for (i in 1 until sortedLatest.size) {
                toPrune.add(sortedLatest[i])
            }
        }

        if (dailyList.size > maxDaily) {
            val sortedDaily = dailyList.sortedWith(
                compareByDescending<VaultFileEntry> { extractChronoStamp(it.name) }
                    .thenByDescending { it.sortKey }
                    .thenByDescending { it.name }
            )
            for (i in maxDaily until sortedDaily.size) {
                toPrune.add(sortedDaily[i])
            }
        }

        if (preResetList.size > maxPreReset) {
            val sortedPre = preResetList.sortedWith(
                compareByDescending<VaultFileEntry> { extractChronoStamp(it.name) }
                    .thenByDescending { it.sortKey }
                    .thenByDescending { it.name }
            )
            for (i in maxPreReset until sortedPre.size) {
                toPrune.add(sortedPre[i])
            }
        }

        return toPrune
    }
}

data class SharedReceiptParseResult(
    val amount: Double?,
    val title: String,
    val dateIso: String?,
    val type: String
)

object VardenkShareHelper {
    private const val AMOUNT_PATTERN =
        """([+-]?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|[+-]?\d+(?:[.,]\d{1,2})?)"""
    private val CURRENCY_FIRST_REGEX = Regex(
        """(?iu)(?:₺|\$|€|(?:^|[^A-Za-z0-9])(?:TL|TRY|USD|EUR))\s*$AMOUNT_PATTERN"""
    )
    private val CURRENCY_AFTER_REGEX = Regex(
        """(?iu)$AMOUNT_PATTERN\s*(?:₺|\$|€|(?:TL|TRY|USD|EUR)(?![A-Za-z0-9]))"""
    )
    private val LABELED_AMOUNT_REGEX = Regex(
        """(?iu)(?:tutar|toplam|bedel|odeme|ödeme|havale|fast|miktar)\s*[:\-]?\s*$AMOUNT_PATTERN(?![0-9A-Za-z.,])"""
    )
    private val ISO_DATE_REGEX = Regex("""\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b""")
    private val TR_DATE_REGEX = Regex("""\b(0?[1-9]|[12]\d|3[01])[./-](0?[1-9]|1[0-2])[./-](20\d{2}|\d{2})\b""")
    private val TIME_REGEX = Regex("""\b\d{1,2}:\d{2}(?::\d{2})?\b""")
    private val INCOME_CUE_REGEX = Regex("""\b(gelen|yatirilan|maas|iade|tahsilat|alacak|kazanc)\b""")
    private val GENERIC_SUBJECT_REGEX = Regex(
        """^(?:islem dekontu|kart harcamasi|dekont|paylasim|fatura|makbuz|bilgilendirme|transfer dekontu)$"""
    )
    private val WHITESPACE_REGEX = Regex("""\s+""")

    fun parseSharedReceipt(
        rawText: String?,
        subject: String? = null,
        fileName: String? = null
    ): SharedReceiptParseResult {
        val cleanFileTitle = fileName?.substringBeforeLast('.')?.replace('_', ' ')?.trim()?.takeIf { it.isNotEmpty() }
        val cleanSubject = subject?.trim()?.takeIf { it.isNotEmpty() }
        val firstBodyLine = rawText?.lineSequence()
            ?.map { stripReceiptNoiseForTitle(it) }
            ?.firstOrNull { it.isNotEmpty() }

        val parts = listOfNotNull(
            cleanSubject,
            rawText?.trim()?.takeIf { it.isNotEmpty() },
            cleanFileTitle
        )
        val combined = parts.joinToString(" ").replace(WHITESPACE_REGEX, " ").trim()
        if (combined.isEmpty()) {
            return SharedReceiptParseResult(amount = null, title = "Paylaşılan Dekont", dateIso = null, type = "expense")
        }

        val amount = extractAmount(combined)
        val dateIso = extractDateIso(combined)
        val foldedCombined = VardenkVaultSanitizer.foldTurkishForFts(combined)
        val type = if (INCOME_CUE_REGEX.containsMatchIn(foldedCombined)) "income" else "expense"

        val isGenericSubject = cleanSubject != null &&
            GENERIC_SUBJECT_REGEX.matches(VardenkVaultSanitizer.foldTurkishForFts(cleanSubject))

        val cleanTitle = when {
            cleanSubject != null && (!isGenericSubject || firstBodyLine == null) ->
                stripReceiptNoiseForTitle(cleanSubject).ifEmpty { cleanSubject.take(80) }
            firstBodyLine != null -> firstBodyLine
            cleanFileTitle != null -> stripReceiptNoiseForTitle(cleanFileTitle).ifEmpty { cleanFileTitle.take(80) }
            else -> "Paylaşılan Dekont"
        }

        return SharedReceiptParseResult(
            amount = amount,
            title = cleanTitle.ifEmpty { "Paylaşılan Dekont" },
            dateIso = dateIso,
            type = type
        )
    }

    private fun stripReceiptNoiseForTitle(candidate: String): String {
        return candidate
            .replace(CURRENCY_AFTER_REGEX, " ")
            .replace(CURRENCY_FIRST_REGEX, " ")
            .replace(ISO_DATE_REGEX, " ")
            .replace(TR_DATE_REGEX, " ")
            .replace(TIME_REGEX, " ")
            .replace(Regex("""^[\s:|.\-]+|[\s:|.\-]+$"""), "")
            .replace(WHITESPACE_REGEX, " ")
            .trim()
            .take(80)
    }

    fun parseFlexibleAmount(raw: String?): Double? {
        if (raw.isNullOrBlank()) return null
        val cleaned = raw.trim().replace("+", "").replace("-", "").replace(" ", "")
        if (cleaned.isEmpty()) return null
        val normalized = when {
            cleaned.contains(',') && cleaned.contains('.') -> {
                if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
                    cleaned.replace(".", "").replace(',', '.')
                } else {
                    cleaned.replace(",", "")
                }
            }
            cleaned.contains(',') -> {
                val commaParts = cleaned.split(',')
                if (commaParts.size > 2 || (commaParts.size == 2 && commaParts[1].length == 3)) {
                    cleaned.replace(",", "")
                } else {
                    cleaned.replace(',', '.')
                }
            }
            cleaned.contains('.') -> {
                val dotParts = cleaned.split('.')
                if (dotParts.size >= 2 && dotParts.drop(1).all { it.length == 3 }) {
                    cleaned.replace(".", "")
                } else {
                    cleaned
                }
            }
            else -> cleaned
        }
        val parsed = normalized.toDoubleOrNull() ?: return null
        return if (!parsed.isNaN() && !parsed.isInfinite() && parsed > 0.0) parsed else null
    }

    private fun extractAmount(text: String): Double? {
        val masked = text
            .replace(ISO_DATE_REGEX, " | ")
            .replace(TR_DATE_REGEX, " | ")
            .replace(TIME_REGEX, " | ")

        val m1 = CURRENCY_AFTER_REGEX.find(masked)?.groupValues?.getOrNull(1)
        parseFlexibleAmount(m1)?.let { return it }

        val m2 = CURRENCY_FIRST_REGEX.find(masked)?.groupValues?.getOrNull(1)
        parseFlexibleAmount(m2)?.let { return it }

        val m3 = LABELED_AMOUNT_REGEX.find(masked)?.groupValues?.getOrNull(1)
        parseFlexibleAmount(m3)?.let { return it }

        return null
    }

    private fun extractDateIso(text: String): String? {
        ISO_DATE_REGEX.find(text)?.let { m ->
            val y = m.groupValues[1]
            val mo = m.groupValues[2].padStart(2, '0')
            val d = m.groupValues[3].padStart(2, '0')
            return "$y-$mo-$d"
        }
        TR_DATE_REGEX.find(text)?.let { m ->
            val d = m.groupValues[1].padStart(2, '0')
            val mo = m.groupValues[2].padStart(2, '0')
            val rawY = m.groupValues[3]
            val y = if (rawY.length == 2) "20$rawY" else rawY
            return "$y-$mo-$d"
        }
        return null
    }
}

object VardenkMoneyFormatter {
    private val TR_LOCALE = Locale("tr", "TR")

    fun formatWidgetMoney(value: Double, currency: String): String {
        val safeVal = if (value.isFinite()) value else 0.0
        val nf = NumberFormat.getNumberInstance(TR_LOCALE).apply {
            maximumFractionDigits = 0
            minimumFractionDigits = 0
            isGroupingUsed = true
        }
        val rounded = round(safeVal)
        val normalized = if (rounded == 0.0) 0.0 else rounded
        val formatted = nf.format(abs(normalized))
        val sign = if (normalized < 0.0) "-" else ""
        val curr = currency.trim().ifBlank { "₺" }
        return "$sign$formatted $curr"
    }
}

object VardenkImageHelper {
    const val MAX_SOURCE_IMAGE_DIM_PX = 16_384
    const val MAX_SOURCE_IMAGE_PIXELS = 64_000_000L

    fun exifOrientationToDegrees(orientation: Int): Float {
        return when (orientation) {
            6 -> 90f
            3 -> 180f
            8 -> 270f
            else -> 0f
        }
    }

    fun computeSafeSampleSize(
        srcWidth: Int,
        srcHeight: Int,
        maxEdgePx: Int = 1024,
        maxDimPx: Int = MAX_SOURCE_IMAGE_DIM_PX,
        maxTotalPixels: Long = MAX_SOURCE_IMAGE_PIXELS
    ): Int? {
        if (srcWidth <= 0 || srcHeight <= 0 || maxEdgePx <= 0) return null
        if (srcWidth > maxDimPx || srcHeight > maxDimPx) return null
        val totalPixels = srcWidth.toLong() * srcHeight.toLong()
        if (totalPixels <= 0L || totalPixels > maxTotalPixels) return null

        var sampleSize = 1
        while ((srcWidth / sampleSize) > maxEdgePx * 2 ||
            (srcHeight / sampleSize) > maxEdgePx * 2
        ) {
            sampleSize *= 2
        }
        return sampleSize
    }
}

object VardenkSqlitePolicy {
    const val FTS_SUBQUERY_WHERE_CLAUSE =
        "t.id IN (SELECT tx_id FROM transactions_fts WHERE search_text MATCH ?)"

    fun upgradeMigrationSteps(oldVersion: Int): List<String> {
        val steps = ArrayList<String>()
        steps.add("ensure_base_tables")
        if (oldVersion < 2) {
            steps.add("ensure_profile_id_column")
        }
        steps.add("create_idx_tx_profile_year")
        steps.add("ensure_indexes_and_fts")
        return steps
    }

    fun shouldUseIncrementalSync(
        incremental: Boolean,
        existingCount: Int,
        incomingCount: Int,
        dirtyCount: Int,
        deletedCount: Int
    ): Boolean {
        if (!incremental) return false
        if (incomingCount < 0 || existingCount < 0) return false
        if (incomingCount == 0) {
            return existingCount == 0
        }
        if (existingCount == 0) return false
        if (dirtyCount == 0 && deletedCount == 0) {
            return existingCount == incomingCount
        }
        val minReachable = (existingCount - deletedCount - dirtyCount).coerceAtLeast(0)
        val maxReachable = existingCount + dirtyCount
        return incomingCount in minReachable..maxReachable
    }
}
