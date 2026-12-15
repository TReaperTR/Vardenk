package com.butcepro.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VardenkUnitTests {

    @Test
    fun foldTurkishForFts_normalizesAllTurkishCharactersAndPunctuation() {
        assertEquals("alisveris merkezi", VardenkVaultSanitizer.foldTurkishForFts("Alışveriş Merkezi!"))
        assertEquals("isyerinde ogle yemegi", VardenkVaultSanitizer.foldTurkishForFts("İŞYERİNDE Öğle Yemeği"))
        assertEquals("cigdem dogalgaz faturasi 2026 11", VardenkVaultSanitizer.foldTurkishForFts("Çiğdem Doğalgaz Faturası (2026-11)"))
        assertEquals("", VardenkVaultSanitizer.foldTurkishForFts("   ---   "))
        assertEquals("", VardenkVaultSanitizer.foldTurkishForFts(null))
    }

    @Test
    fun buildFtsMatchQuery_buildsSafePrefixTokensAndRejectsOperators() {
        assertEquals("migros* sut*", VardenkVaultSanitizer.buildFtsMatchQuery("MİGROS + Süt!"))
        assertEquals("a1* b2* c3* d4* e5* f6* g7* h8*", VardenkVaultSanitizer.buildFtsMatchQuery("a1 b2 c3 d4 e5 f6 g7 h8 i9 j10"))
        assertNull(VardenkVaultSanitizer.buildFtsMatchQuery("... ***"))
    }

    @Test
    fun stripSecretsFromRawJson_removesPinCodePinSaltPinIterAndTokensAtAllDepths() {
        val raw = """
            {
              "token": "secret-top",
              "githubToken": "ghp_123456",
              "syncToken": "sync_abc",
              "syncConfig": { "gistId": "g1", "token": "nested-tok" },
              "settings": {
                "currency": "TRY",
                "pinCode": "1234",
                "pin\u0043ode": "5678",
                "pinSalt": "salt_hex_abc",
                "pinIter": 100000,
                "nested": { "token": "deep", "safe": true }
              },
              "transactions": [
                { "id": "tx-1", "amount": 150.5, "pinCode": "9999", "pinSalt": "inner_salt", "pinIter": 2500 }
              ]
            }
        """.trimIndent()

        val cleaned = VardenkVaultSanitizer.stripSecretsFromRawJson(raw)
        assertFalse(cleaned.contains("ghp_123456"))
        assertFalse(cleaned.contains("secret-top"))
        assertFalse(cleaned.contains("sync_abc"))
        assertFalse(cleaned.contains("syncConfig"))
        assertFalse(cleaned.contains("1234"))
        assertFalse(cleaned.contains("5678"))
        assertFalse(cleaned.contains("9999"))
        assertFalse(cleaned.contains("pinCode"))
        assertFalse(cleaned.contains("pinSalt"))
        assertFalse(cleaned.contains("pinIter"))
        assertFalse(cleaned.contains("salt_hex_abc"))
        assertFalse(cleaned.contains("inner_salt"))
        assertTrue(cleaned.contains("\"currency\":\"TRY\""))
        assertTrue(cleaned.contains("\"safe\":true"))
        assertTrue(cleaned.contains("\"amount\":150.5"))
    }

    @Test
    fun selectFilesToPrune_cleansOldDailyAutoTimestampedAndPreResetFiles() {
        val entries = ArrayList<VaultFileEntry>()
        entries.add(VaultFileEntry("vardenk-latest.json", 9999L, 1L))
        entries.add(VaultFileEntry("vardenk-latest (1).json", 5000L, 2L))

        for (day in 1..12) {
            val d = day.toString().padStart(2, '0')
            entries.add(VaultFileEntry("vardenk-2026-11-$d.json", day.toLong(), 100L + day))
        }
        entries.add(VaultFileEntry("vardenk-auto-20261125-120000.json", 50L, 201L))
        entries.add(VaultFileEntry("vardenk-auto-20261126-130000 (1).json", 60L, 202L))
        entries.add(VaultFileEntry("vardenk-2026-11-26-20261126-140000.json", 70L, 203L))
        entries.add(VaultFileEntry("vardenk-auto-20250101-090000.json", 1L, 204L))

        for (i in 1..7) {
            entries.add(VaultFileEntry("vardenk-pre-reset-2026-11-0$i-120000.json", i.toLong(), 300L + i))
        }

        val pruned = VardenkVaultPruner.selectFilesToPrune(entries, maxDaily = 14, maxPreReset = 5)
        val prunedNames = pruned.map { it.name }.toSet()

        assertFalse(prunedNames.contains("vardenk-latest.json"))
        assertTrue(prunedNames.contains("vardenk-latest (1).json"))
        assertTrue(prunedNames.contains("vardenk-auto-20250101-090000.json"))
        assertTrue(prunedNames.contains("vardenk-2026-11-01.json"))
        assertFalse(prunedNames.contains("vardenk-2026-11-26-20261126-140000.json"))
        assertFalse(prunedNames.contains("vardenk-auto-20261126-130000 (1).json"))
        assertTrue(prunedNames.contains("vardenk-pre-reset-2026-11-01-120000.json"))
        assertTrue(prunedNames.contains("vardenk-pre-reset-2026-11-02-120000.json"))
        assertFalse(prunedNames.contains("vardenk-pre-reset-2026-11-07-120000.json"))
        assertEquals(5, pruned.size)
    }

    @Test
    fun vaultPruner_classifiesAllBackupBucketsAndStamps() {
        assertEquals(VaultBucket.LATEST, VardenkVaultPruner.classifyVaultFile("vardenk-latest.json"))
        assertEquals(VaultBucket.LATEST, VardenkVaultPruner.classifyVaultFile("vardenk-latest (2).json"))
        assertEquals(VaultBucket.DAILY_OR_AUTO, VardenkVaultPruner.classifyVaultFile("vardenk-2026-11-26.json"))
        assertEquals(VaultBucket.DAILY_OR_AUTO, VardenkVaultPruner.classifyVaultFile("vardenk-auto-20261126-140500.json"))
        assertEquals(VaultBucket.PRE_RESET, VardenkVaultPruner.classifyVaultFile("vardenk-pre-reset-2026-11-26-140500.json"))
        assertEquals(VaultBucket.OTHER, VardenkVaultPruner.classifyVaultFile("notes.json"))
        assertEquals("20261126140500", VardenkVaultPruner.extractChronoStamp("vardenk-auto-20261126-140500.json"))
        assertEquals("20261126000000", VardenkVaultPruner.extractChronoStamp("vardenk-2026-11-26.json"))
    }

    @Test
    fun parseSharedReceipt_parsesTurkishAmountsDatesAndType() {
        val expense = VardenkShareHelper.parseSharedReceipt(
            rawText = "Migros Market harcamaniz 1.250,75 TL onaylandi 26.11.2026",
            subject = "Kart Harcamasi"
        )
        assertNotNull(expense.amount)
        assertEquals(1250.75, expense.amount!!, 0.001)
        assertEquals("2026-11-26", expense.dateIso)
        assertEquals("expense", expense.type)
        assertTrue(expense.title.isNotBlank())

        val income = VardenkShareHelper.parseSharedReceipt(
            rawText = "Hesabiniza +4.500,00 TL Gelen Transfer ACME AS 26/11/2026",
            subject = null
        )
        assertNotNull(income.amount)
        assertEquals(4500.0, income.amount!!, 0.001)
        assertEquals("2026-11-26", income.dateIso)
        assertEquals("income", income.type)
    }

    @Test
    fun parseSharedReceipt_parsesMillionAmountsAndUsdFormat() {
        val million = VardenkShareHelper.parseSharedReceipt(
            rawText = "Arac odemesi 1.250.000 TL tamamlandi 2026-11-26",
            subject = null
        )
        assertNotNull(million.amount)
        assertEquals(1250000.0, million.amount!!, 0.001)

        val usd = VardenkShareHelper.parseSharedReceipt(
            rawText = "Bulut aboneligi 1,250.00 USD cekildi 26.11.2026",
            subject = null
        )
        assertNotNull(usd.amount)
        assertEquals(1250.0, usd.amount!!, 0.001)

        val plainThousands = VardenkShareHelper.parseSharedReceipt(
            rawText = "Aidat odemesi 1.250 TL",
            subject = null
        )
        assertNotNull(plainThousands.amount)
        assertEquals(1250.0, plainThousands.amount!!, 0.001)
    }

    @Test
    fun parseSharedReceipt_ignoresDateAndTimeFalsePositives() {
        val withDateBeforeAmount = VardenkShareHelper.parseSharedReceipt(
            rawText = "Ödeme: 26.11.2026 tarihinde 345,50 TL",
            subject = null
        )
        assertNotNull(withDateBeforeAmount.amount)
        assertEquals(345.5, withDateBeforeAmount.amount!!, 0.001)
        assertEquals("2026-11-26", withDateBeforeAmount.dateIso)

        val onlyDateAndTime = VardenkShareHelper.parseSharedReceipt(
            rawText = "Ödeme: 26.11.2026 14:30",
            subject = null
        )
        assertNull(onlyDateAndTime.amount)
        assertEquals("2026-11-26", onlyDateAndTime.dateIso)
    }

    @Test
    fun parseSharedReceipt_prefersMeaningfulBodyLineWhenSubjectIsGeneric() {
        val res = VardenkShareHelper.parseSharedReceipt(
            rawText = "BIM Birlesik Magazalar\n245,00 TL 26.11.2026",
            subject = "İşlem Dekontu"
        )
        assertNotNull(res.amount)
        assertEquals(245.0, res.amount!!, 0.001)
        assertTrue(res.title.contains("BIM"))
        assertFalse(res.title.equals("İşlem Dekontu", ignoreCase = true))
    }

    @Test
    fun parseSharedReceipt_parsesPdfFilenameAmounts() {
        val pdfNameOnly = VardenkShareHelper.parseSharedReceipt(
            rawText = null,
            subject = null,
            fileName = "Dekont_245.50_TL_IETT.pdf"
        )
        assertNotNull(pdfNameOnly.amount)
        assertEquals(245.5, pdfNameOnly.amount!!, 0.001)

        val compactTrPdf = VardenkShareHelper.parseSharedReceipt(
            rawText = null,
            subject = null,
            fileName = "Fis_1.250,75TL_Migros.pdf"
        )
        assertNotNull(compactTrPdf.amount)
        assertEquals(1250.75, compactTrPdf.amount!!, 0.001)
    }

    @Test
    fun backgroundPushPolicy_blocksPlaintextPushWhenE2eeActive() {
        val e2eeFromConf = BackgroundPushPolicy.isE2eeActive(
            e2eeConfEnabled = true,
            e2eeConfLocked = false,
            legacyE2eeFlag = false,
            syncE2eeFlag = false,
            payloadFormat = ""
        )
        assertTrue(e2eeFromConf)

        val decision = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = true,
            e2eeActive = e2eeFromConf,
            gistId = "gist-123",
            tokenFromSyncConfig = "ghp_plaintext",
            tokenFromSecureStore = "ghp_secure",
            payloadBytes = 85_000
        )
        assertFalse(decision.allowed)
        assertEquals("e2ee_active_plaintext_blocked", decision.reason)

        assertTrue(
            BackgroundPushPolicy.isE2eeActive(
                e2eeConfEnabled = false,
                e2eeConfLocked = true,
                legacyE2eeFlag = false,
                syncE2eeFlag = false,
                payloadFormat = null
            )
        )
        assertTrue(
            BackgroundPushPolicy.isE2eeActive(
                e2eeConfEnabled = false,
                e2eeConfLocked = false,
                legacyE2eeFlag = false,
                syncE2eeFlag = false,
                payloadFormat = "vardenk-e2ee-v1"
            )
        )
    }

    @Test
    fun backgroundPushPolicy_prioritizesSyncGithubTokenFromSecureStore() {
        assertEquals("sync_github_token", BackgroundPushPolicy.SECURE_TOKEN_KEY_PRIORITY.first())

        val decision = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = true,
            e2eeActive = false,
            gistId = "gist-xyz",
            tokenFromSyncConfig = "",
            tokenFromSecureStore = "ghp_keystore_token_ok",
            payloadBytes = 75_000
        )
        assertTrue(decision.allowed)
        assertEquals("ok", decision.reason)
        assertEquals("ghp_keystore_token_ok", decision.resolvedToken)
    }

    @Test
    fun backgroundPushPolicy_enforcesThresholdPendingAndAutoSyncFlags() {
        val underThreshold = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = true,
            e2eeActive = false,
            gistId = "g1",
            tokenFromSyncConfig = "",
            tokenFromSecureStore = "ghp_ok",
            payloadBytes = 59_999
        )
        assertFalse(underThreshold.allowed)
        assertEquals("below_keepalive_threshold", underThreshold.reason)

        val notPending = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = false,
            e2eeActive = false,
            gistId = "g1",
            tokenFromSyncConfig = "",
            tokenFromSecureStore = "ghp_ok",
            payloadBytes = 90_000
        )
        assertFalse(notPending.allowed)
        assertEquals("nothing_pending", notPending.reason)

        val autoDisabled = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = false,
            pendingPush = true,
            e2eeActive = false,
            gistId = "g1",
            tokenFromSyncConfig = "",
            tokenFromSecureStore = "ghp_ok",
            payloadBytes = 90_000
        )
        assertFalse(autoDisabled.allowed)
        assertEquals("auto_sync_disabled", autoDisabled.reason)

        val missingToken = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = true,
            e2eeActive = false,
            gistId = "g1",
            tokenFromSyncConfig = "",
            tokenFromSecureStore = null,
            payloadBytes = 90_000
        )
        assertFalse(missingToken.allowed)
        assertEquals("missing_token", missingToken.reason)
    }

    @Test
    fun pluginFallbackMetadata_matchesV800AndVersionCode27() {
        assertEquals("8.0.0", ButceProNativePlugin.FALLBACK_VERSION_NAME)
        assertEquals(27L, ButceProNativePlugin.FALLBACK_VERSION_CODE)
    }

    @Test
    fun parseSharedReceipt_masksTwoDigitTurkishDatesAndExpandsIso() {
        val onlyShortDate = VardenkShareHelper.parseSharedReceipt(
            rawText = "Ödeme: 26.11.26 14:30",
            subject = null
        )
        assertNull(onlyShortDate.amount)
        assertEquals("2026-11-26", onlyShortDate.dateIso)

        val shortDateWithAmount = VardenkShareHelper.parseSharedReceipt(
            rawText = "POS: 26/11/26 tutar 420,50 TL",
            subject = null
        )
        assertNotNull(shortDateWithAmount.amount)
        assertEquals(420.5, shortDateWithAmount.amount!!, 0.001)
        assertEquals("2026-11-26", shortDateWithAmount.dateIso)
    }

    @Test
    fun widgetMoneyFormatter_handlesNonFiniteNegativeZeroAndGrouping() {
        assertEquals("0 ₺", VardenkMoneyFormatter.formatWidgetMoney(Double.NaN, "₺"))
        assertEquals("0 ₺", VardenkMoneyFormatter.formatWidgetMoney(Double.POSITIVE_INFINITY, "₺"))
        assertEquals("0 ₺", VardenkMoneyFormatter.formatWidgetMoney(Double.NEGATIVE_INFINITY, "₺"))
        assertEquals("0 ₺", VardenkMoneyFormatter.formatWidgetMoney(-0.3, ""))
        assertEquals("-1.250 ₺", VardenkMoneyFormatter.formatWidgetMoney(-1250.4, "₺"))
        assertEquals("1.250.000 ₺", VardenkMoneyFormatter.formatWidgetMoney(1_250_000.0, "₺"))
    }

    @Test
    fun sqlitePolicy_enforcesUpgradeOrderBeforeProfileIndexAndSafeFtsSubquery() {
        val v1UpgradeSteps = VardenkSqlitePolicy.upgradeMigrationSteps(1)
        val colIdx = v1UpgradeSteps.indexOf("ensure_profile_id_column")
        val idxIdx = v1UpgradeSteps.indexOf("create_idx_tx_profile_year")
        assertTrue(colIdx >= 0)
        assertTrue(idxIdx > colIdx)

        assertTrue(VardenkSqlitePolicy.FTS_SUBQUERY_WHERE_CLAUSE.contains("IN (SELECT tx_id FROM transactions_fts WHERE search_text MATCH ?)"))
        assertFalse(VardenkSqlitePolicy.FTS_SUBQUERY_WHERE_CLAUSE.contains("INNER JOIN"))
    }

    @Test
    fun sqlitePolicy_fallsBackToFullRebuildOnEmptyResetOrRowDrift() {
        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 25,
                incomingCount = 0,
                dirtyCount = 0,
                deletedCount = 0
            )
        )
        assertTrue(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 0,
                incomingCount = 0,
                dirtyCount = 0,
                deletedCount = 0
            )
        )
        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 100,
                incomingCount = 105,
                dirtyCount = 0,
                deletedCount = 0
            )
        )
        assertTrue(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 100,
                incomingCount = 101,
                dirtyCount = 1,
                deletedCount = 0
            )
        )
        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 100,
                incomingCount = 150,
                dirtyCount = 2,
                deletedCount = 0
            )
        )
    }

    @Test
    fun imageHelper_mapsExifRotationAndRejectsExtremeDimensions() {
        assertEquals(90f, VardenkImageHelper.exifOrientationToDegrees(6), 0.001f)
        assertEquals(180f, VardenkImageHelper.exifOrientationToDegrees(3), 0.001f)
        assertEquals(270f, VardenkImageHelper.exifOrientationToDegrees(8), 0.001f)
        assertEquals(0f, VardenkImageHelper.exifOrientationToDegrees(1), 0.001f)

        assertEquals(1, VardenkImageHelper.computeSafeSampleSize(1200, 900, 1024))
        assertEquals(2, VardenkImageHelper.computeSafeSampleSize(4000, 3000, 1024))
        assertNull(VardenkImageHelper.computeSafeSampleSize(0, 1000, 1024))
        assertNull(VardenkImageHelper.computeSafeSampleSize(20_000, 20_000, 1024))
        assertNull(VardenkImageHelper.computeSafeSampleSize(10_000, 10_000, 1024))
    }

    @Test
    fun sqlitePolicy_boundaryNegativeAndV2MigrationGuards() {
        val v2Steps = VardenkSqlitePolicy.upgradeMigrationSteps(2)
        assertFalse(v2Steps.contains("ensure_profile_id_column"))
        assertTrue(v2Steps.contains("create_idx_tx_profile_year"))

        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = false,
                existingCount = 50,
                incomingCount = 50,
                dirtyCount = 1,
                deletedCount = 0
            )
        )
        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 0,
                incomingCount = 5,
                dirtyCount = 5,
                deletedCount = 0
            )
        )
        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = -1,
                incomingCount = 5,
                dirtyCount = 1,
                deletedCount = 0
            )
        )
        assertTrue(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 10,
                incomingCount = 7,
                dirtyCount = 0,
                deletedCount = 3
            )
        )
        assertFalse(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 10,
                incomingCount = 6,
                dirtyCount = 0,
                deletedCount = 3
            )
        )
    }

    @Test
    fun wizardPartialUpdates_incrementalPolicyFtsFoldingAndSecretSanitization() {
        // Adim 2 hizli kayit (+1 yeni islem) ve Adim 3 detay guncellemesi (yerinde upsert)
        assertTrue(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 42,
                incomingCount = 43,
                dirtyCount = 1,
                deletedCount = 0
            )
        )
        assertTrue(
            VardenkSqlitePolicy.shouldUseIncrementalSync(
                incremental = true,
                existingCount = 43,
                incomingCount = 43,
                dirtyCount = 1,
                deletedCount = 0
            )
        )

        // Turkce aksanli sihirbaz kayitlarinin FTS4 on-ek arama tutarliligi
        val foldedWizardText = VardenkVaultSanitizer.foldTurkishForFts(
            "Şirket Kasa Z-Özet — Öğle Ödemesi (İşletme) Bulaşık Makinesi 6/12"
        )
        assertTrue(foldedWizardText.contains("sirket"))
        assertTrue(foldedWizardText.contains("ozet"))
        assertTrue(foldedWizardText.contains("ogle"))
        assertTrue(foldedWizardText.contains("isletme"))
        assertEquals(
            "ogle* odemesi* sirket*",
            VardenkVaultSanitizer.buildFtsMatchQuery("Öğle Ödemesi Şirket")
        )

        // Isletme profil kimligi korunurken sizdirilmis gizli anahtarlarin temizlenmesi
        val wizardPayload = """
            {
              "version": "4.5.0",
              "transactions": [
                {
                  "id": "wiz-tx-1",
                  "profileId": "business",
                  "title": "Kasa Z-Özet",
                  "amount": 1850.25,
                  "token": "ghp_should_not_persist",
                  "pinSalt": "salt_leak",
                  "pinIter": 100000
                }
              ]
            }
        """.trimIndent()
        val sanitized = VardenkVaultSanitizer.stripSecretsFromRawJson(wizardPayload)
        assertTrue(sanitized.contains("\"profileId\":\"business\""))
        assertTrue(sanitized.contains("\"id\":\"wiz-tx-1\""))
        assertFalse(sanitized.contains("ghp_should_not_persist"))
        assertFalse(sanitized.contains("salt_leak"))
        assertFalse(sanitized.contains("pinIter"))
    }

    @Test
    fun publicLaunchZeroKnowledgeRelay_sanitizationAndPlaintextPushGate() {
        val relayStateJson = """
            {
              "version": "5.0.0",
              "relayKey": "rk_secret_top_01",
              "syncKey": "sk_secret_top_02",
              "relayToken": "rt_bearer_top_03",
              "passphrase": "my-vault-passphrase",
              "e2eePassphrase": "my-e2ee-passphrase",
              "recoveryKey": "VDK-AAAA-BBBB-CCCC-DDDD",
              "settings": {
                "currency": "TRY",
                "pinSalt": "pbkdf2_salt_v5",
                "pinIter": 100000,
                "cloudRelay": {
                  "relayKey": "rk_nested_secret",
                  "syncKey": "sk_nested_secret",
                  "relayToken": "rt_nested_secret",
                  "roomId": "public-room-alias"
                }
              },
              "transactions": [
                {
                  "id": "v5-tx-1",
                  "profileId": "personal",
                  "amount": 925.5,
                  "passphrase": "leak_inside_tx"
                }
              ]
            }
        """.trimIndent()

        val sanitized = VardenkVaultSanitizer.stripSecretsFromRawJson(relayStateJson)
        for (secret in listOf(
            "rk_secret_top_01",
            "sk_secret_top_02",
            "rt_bearer_top_03",
            "my-vault-passphrase",
            "my-e2ee-passphrase",
            "VDK-AAAA-BBBB-CCCC-DDDD",
            "pbkdf2_salt_v5",
            "rk_nested_secret",
            "sk_nested_secret",
            "rt_nested_secret",
            "leak_inside_tx",
            "relayKey",
            "syncKey",
            "relayToken",
            "passphrase",
            "e2eePassphrase",
            "recoveryKey",
            "pinSalt",
            "pinIter"
        )) {
            assertFalse("Secret leaked into vault/SQLite JSON: $secret", sanitized.contains(secret))
        }
        assertTrue(sanitized.contains("\"version\":\"5.0.0\""))
        assertTrue(sanitized.contains("\"roomId\":\"public-room-alias\""))
        assertTrue(sanitized.contains("\"profileId\":\"personal\""))
        assertTrue(sanitized.contains("\"amount\":925.5"))

        val e2eeEnvelopeActive = BackgroundPushPolicy.isE2eeActive(
            e2eeConfEnabled = false,
            e2eeConfLocked = false,
            legacyE2eeFlag = false,
            syncE2eeFlag = false,
            payloadFormat = "vardenk-e2ee-v1"
        )
        assertTrue(e2eeEnvelopeActive)

        val blockedByEnvelope = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = true,
            e2eeActive = e2eeEnvelopeActive,
            gistId = "gist-v500",
            tokenFromSyncConfig = "",
            tokenFromSecureStore = "ghp_valid_keystore_token",
            payloadBytes = 120_000
        )
        assertFalse(blockedByEnvelope.allowed)
        assertEquals("e2ee_active_plaintext_blocked", blockedByEnvelope.reason)

        val blockedByLockedConf = BackgroundPushPolicy.canExecutePlaintextPush(
            autoSync = true,
            pendingPush = true,
            e2eeActive = BackgroundPushPolicy.isE2eeActive(
                e2eeConfEnabled = true,
                e2eeConfLocked = true,
                legacyE2eeFlag = false,
                syncE2eeFlag = false,
                payloadFormat = ""
            ),
            gistId = "gist-v500",
            tokenFromSyncConfig = "ghp_plaintext",
            tokenFromSecureStore = "ghp_valid_keystore_token",
            payloadBytes = 120_000
        )
        assertFalse(blockedByLockedConf.allowed)
        assertEquals("e2ee_active_plaintext_blocked", blockedByLockedConf.reason)
    }
}
