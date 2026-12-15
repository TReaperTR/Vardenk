package com.butcepro.app

import android.app.Notification
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.util.Locale

class ButceProNotificationListener : NotificationListenerService() {

    companion object {
        private val TR_LOCALE = Locale("tr", "TR")
        private val mainHandler = Handler(Looper.getMainLooper())

        private val BANK_PACKAGES: Map<String, String> = mapOf(
            "com.garanti.cepsubesi" to "Garanti BBVA",
            "com.pozitron.iscep" to "İşCep",
            "com.finansbank.enpara" to "Enpara",
            "com.akbank.android.apps.akbank_direkt" to "Akbank",
            "com.ykb.android" to "Yapı Kredi",
            "com.ziraat.ziraatmobil" to "Ziraat Bankası",
            "com.vakifbank.mobile" to "VakıfBank",
            "com.finansbank.mobile.cepsubesi" to "QNB",
            "com.denizbank.mobildeniz" to "DenizBank",
            "com.tmob.tablet.halkbank" to "Halkbank",
            "com.halkbank.mobil" to "Halkbank",
            "com.teb" to "TEB",
            "com.ingbanktr.ingmobil" to "ING",
            "com.kuveytturk.mobil" to "Kuveyt Türk",
            "com.mobillium.papara" to "Papara",
            "com.akbank.tosla" to "Tosla",
            "com.isbank.nays" to "Nays",
            "com.fibabanka.fiba" to "Fibabanka",
            "com.sekerbank.mobil" to "Şekerbank",
            "com.albarakaapp" to "Albaraka Türk",
            "com.turkiyefinans.mobil" to "Türkiye Finans",
            "com.odeabank.mobile" to "Odeabank",
            "com.burgan.on" to "ON / Burgan",
            "com.alternatifbank.mobil" to "Alternatif Bank"
        )

        private val KEYWORD_BANK_RULES: List<Pair<Regex, String>> = listOf(
            Regex("""garanti""", RegexOption.IGNORE_CASE) to "Garanti BBVA",
            Regex("""iscep|iş\s*bank|isbank""", RegexOption.IGNORE_CASE) to "İşCep",
            Regex("""enpara""", RegexOption.IGNORE_CASE) to "Enpara",
            Regex("""akbank""", RegexOption.IGNORE_CASE) to "Akbank",
            Regex("""yap[ıi]\s*kredi|\.ykb\.|world\s*mobil""", RegexOption.IGNORE_CASE) to "Yapı Kredi",
            Regex("""ziraat""", RegexOption.IGNORE_CASE) to "Ziraat Bankası",
            Regex("""vak[ıi]f\s*bank|vakifbank""", RegexOption.IGNORE_CASE) to "VakıfBank",
            Regex("""qnb|finansbank""", RegexOption.IGNORE_CASE) to "QNB",
            Regex("""deniz\s*bank|mobildeniz""", RegexOption.IGNORE_CASE) to "DenizBank",
            Regex("""halk\s*bank|halkbank""", RegexOption.IGNORE_CASE) to "Halkbank",
            Regex("""(?:^|\.)teb(?:$|\.)|cepteteb""", RegexOption.IGNORE_CASE) to "TEB",
            Regex("""ing\s*bank|ingbank|ingmobil""", RegexOption.IGNORE_CASE) to "ING",
            Regex("""kuveyt\s*t[üu]rk|kuveytturk""", RegexOption.IGNORE_CASE) to "Kuveyt Türk",
            Regex("""papara""", RegexOption.IGNORE_CASE) to "Papara",
            Regex("""tosla""", RegexOption.IGNORE_CASE) to "Tosla",
            Regex("""nays""", RegexOption.IGNORE_CASE) to "Nays",
            Regex("""fiba\s*bank|fibabanka""", RegexOption.IGNORE_CASE) to "Fibabanka",
            Regex("""[şs]eker\s*bank|sekerbank""", RegexOption.IGNORE_CASE) to "Şekerbank",
            Regex("""albaraka""", RegexOption.IGNORE_CASE) to "Albaraka Türk",
            Regex("""t[üu]rkiye\s*finans|turkiyefinans""", RegexOption.IGNORE_CASE) to "Türkiye Finans",
            Regex("""odea\s*bank|odeabank""", RegexOption.IGNORE_CASE) to "Odeabank",
            Regex("""burgan""", RegexOption.IGNORE_CASE) to "ON / Burgan",
            Regex("""alternatif\s*bank|alternatifbank""", RegexOption.IGNORE_CASE) to "Alternatif Bank"
        )

        private val OTP_PHRASES = listOf(
            "doğrulama kodu",
            "dogrulama kodu",
            "tek kullanımlık",
            "tek kullanimlik",
            "onay kodu",
            "güvenlik kodu",
            "guvenlik kodu",
            "giriş kodu",
            "giris kodu",
            "aktivasyon kodu",
            "3d secure kodu"
        )

        private val OTP_PASSWORD_REGEX = Regex(
            """(?<![a-zA-ZçğıöşüÇĞİÖŞÜ])(?:şifre(?!siz)[a-zA-ZçğıöşüÇĞİÖŞÜ]*|sifre(?!siz)[a-zA-ZçğıöşüÇĞİÖŞÜ]*|otp)(?![a-zA-ZçğıöşüÇĞİÖŞÜ])""",
            RegexOption.IGNORE_CASE
        )

        private val CURRENCY_AMOUNT_REGEX = Regex(
            """(?:\d[\d.,]*\s*(?:tl|₺|try|usd|\$|eur|€)(?=$|[^a-zA-ZçğıöşüÇĞİÖŞÜ])|(?:tl|₺|try|usd|\$|eur|€)\s*\d[\d.,]*)""",
            RegexOption.IGNORE_CASE
        )

        private val TRANSACTION_VERB_REGEX = Regex(
            """(?:harcama|ödem|odem|transfer|havale|eft|fast\b|yatırıldı|yatirildi|kartınız|kartiniz|pos\b|çekim|cekim|alışveriş|alisveris|tahsilat|iade|hesabınıza|hesabiniza|hesabınızdan|hesabinizdan|tutarında|tutarinda|maaş|maas|fatura|bakiye)""",
            RegexOption.IGNORE_CASE
        )

        fun resolveKnownBankName(context: Context, packageName: String): String? {
            val exact = BANK_PACKAGES[packageName]
            if (exact != null) return exact

            val lowerPkg = packageName.lowercase(TR_LOCALE)
            for ((regex, bank) in KEYWORD_BANK_RULES) {
                if (regex.containsMatchIn(lowerPkg)) return bank
            }

            val appLabel = try {
                val pm = context.packageManager
                val appInfo = pm.getApplicationInfo(packageName, 0)
                pm.getApplicationLabel(appInfo).toString()
            } catch (_: Exception) {
                ""
            }
            if (appLabel.isNotEmpty()) {
                val lowerLabel = appLabel.lowercase(TR_LOCALE)
                for ((regex, bank) in KEYWORD_BANK_RULES) {
                    if (regex.containsMatchIn(lowerLabel)) return bank
                }
            }
            return null
        }

        fun inferBankFromText(text: String): String {
            val lowerText = text.lowercase(TR_LOCALE)
            for ((regex, bank) in KEYWORD_BANK_RULES) {
                if (regex.containsMatchIn(lowerText)) return bank
            }
            return "Banka / SMS"
        }

        fun isOtpMessage(text: String): Boolean {
            val lower = text.lowercase(TR_LOCALE)
            if (OTP_PHRASES.any { lower.contains(it) }) return true
            return OTP_PASSWORD_REGEX.containsMatchIn(lower)
        }

        fun containsCurrencyAmount(text: String): Boolean {
            return CURRENCY_AMOUNT_REGEX.containsMatchIn(text)
        }

        fun containsTransactionVerb(text: String): Boolean {
            return TRANSACTION_VERB_REGEX.containsMatchIn(text.lowercase(TR_LOCALE))
        }

        fun formatPayload(bankName: String, title: String, body: String): String {
            val cleanTitle = title.replace(Regex("\\s+"), " ").trim()
            val cleanBody = body.replace(Regex("\\s+"), " ").trim()
            val combined = when {
                cleanTitle.isEmpty() -> cleanBody
                cleanBody.isEmpty() -> cleanTitle
                cleanBody.contains(cleanTitle, ignoreCase = true) -> cleanBody
                cleanTitle.equals(bankName, ignoreCase = true) -> cleanBody
                else -> "$cleanTitle - $cleanBody"
            }
            if (combined.isEmpty()) return ""
            if (combined.contains("|") || combined.startsWith(bankName, ignoreCase = true)) {
                return combined
            }
            return "$bankName | $combined"
        }

        fun isJsOkTrue(rawResult: String?): Boolean {
            if (rawResult.isNullOrBlank() || rawResult == "null" || rawResult == "undefined") return false
            return try {
                JSONObject(rawResult).optBoolean("ok", false)
            } catch (_: Exception) {
                rawResult.contains("\"ok\":true") || rawResult.contains("\"ok\": true")
            }
        }

        fun dispatchToWebView(
            context: Context,
            queuedId: Long,
            formattedPayload: String,
            epochMs: Long,
            dedupHash: String,
            onResult: ((Boolean) -> Unit)? = null
        ) {
            if (!ButceProBridgeHolder.isReady()) {
                onResult?.invoke(false)
                return
            }
            val appCtx = context.applicationContext
            val js = "window.ButceProNativeBridge && window.ButceProNativeBridge.receiveNotification(" +
                JSONObject.quote(formattedPayload) + "," +
                epochMs + "," +
                JSONObject.quote(dedupHash) + ")"

            mainHandler.post {
                val wv = ButceProBridgeHolder.getWebView()
                if (wv == null || !wv.isAttachedToWindow) {
                    onResult?.invoke(false)
                    return@post
                }
                wv.evaluateJavascript(js) { rawResult ->
                    val ok = isJsOkTrue(rawResult)
                    if (ok && queuedId > 0L) {
                        NotificationQueueStore.getInstance(appCtx).markDelivered(queuedId)
                    }
                    onResult?.invoke(ok)
                }
            }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        try {
            val statusNotif = sbn ?: return
            val pkg = statusNotif.packageName ?: return
            if (pkg == applicationContext.packageName) return

            val notification = statusNotif.notification ?: return
            if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
            if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return
            val extras = notification.extras ?: return

            val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
            val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
            val normalText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
            val body = if (bigText.isNotEmpty()) bigText else normalText

            val rawCombined = listOf(title, body).filter { it.isNotEmpty() }.joinToString(" ")
            if (rawCombined.isBlank()) return
            if (isOtpMessage(rawCombined)) return

            val knownBank = resolveKnownBankName(applicationContext, pkg)
            val isFinancialNotification = if (knownBank != null) {
                containsCurrencyAmount(rawCombined)
            } else {
                containsCurrencyAmount(rawCombined) && containsTransactionVerb(rawCombined)
            }
            if (!isFinancialNotification) return

            val bankName = knownBank ?: inferBankFromText(rawCombined)
            val formattedPayload = formatPayload(bankName, title, body)
            if (formattedPayload.isBlank()) return

            val epochMs = if (statusNotif.postTime > 0L) statusNotif.postTime else System.currentTimeMillis()
            val queueStore = NotificationQueueStore.getInstance(applicationContext)
            val enqueued = queueStore.enqueue(pkg, bankName, formattedPayload, epochMs)
            if (enqueued.deduplicated || enqueued.id <= 0L) return

            dispatchToWebView(
                context = applicationContext,
                queuedId = enqueued.id,
                formattedPayload = formattedPayload,
                epochMs = epochMs,
                dedupHash = enqueued.dedupHash
            )
        } catch (_: Throwable) {
            // Never allow malformed third-party notification payloads to crash the listener service.
        }
    }
}
