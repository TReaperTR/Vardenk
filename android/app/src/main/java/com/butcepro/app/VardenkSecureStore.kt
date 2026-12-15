package com.butcepro.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.InvalidKeyException
import java.security.KeyStore
import java.security.KeyStoreException
import java.security.UnrecoverableKeyException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Android Keystore (AES-256-GCM) tabanli yerel gizli anahtar saklama kasasi.
 * GitHub belirteci gibi gizli degerleri donanim destekli anahtarla sifreleyerek
 * uygulama ici SharedPreferences altinda tutar.
 */
class VardenkSecureStore(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    companion object {
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "vardenk_master_key_v1"
        private const val PREFS_NAME = "vardenk_secure_prefs_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_TAG_BITS = 128
        private const val PAYLOAD_PREFIX = "v1:"
    }

    @Synchronized
    fun get(key: String): Pair<Boolean, String?> {
        val cleanKey = key.trim()
        if (cleanKey.isEmpty()) return false to null
        val raw = prefs.getString(cleanKey, null) ?: return false to null
        return try {
            val decrypted = decryptString(raw)
            if (decrypted != null) true to decrypted else false to null
        } catch (ex: Throwable) {
            if (isCorruptedOrInvalidatedKeyError(ex)) {
                resetCorruptedKeySafely()
            }
            false to null
        }
    }

    @Synchronized
    fun set(key: String, value: String): Boolean {
        val cleanKey = key.trim()
        if (cleanKey.isEmpty()) return false
        return try {
            val encrypted = encryptString(value) ?: return false
            prefs.edit().putString(cleanKey, encrypted).commit()
        } catch (ex: Throwable) {
            if (isCorruptedOrInvalidatedKeyError(ex)) {
                resetCorruptedKeySafely()
                try {
                    val retried = encryptString(value) ?: return false
                    return prefs.edit().putString(cleanKey, retried).commit()
                } catch (_: Throwable) {
                    return false
                }
            }
            false
        }
    }

    @Synchronized
    fun delete(key: String): Boolean {
        val cleanKey = key.trim()
        if (cleanKey.isEmpty()) return false
        return prefs.edit().remove(cleanKey).commit()
    }

    @Synchronized
    fun findFirstNonBlank(candidateKeys: List<String>): String? {
        for (k in candidateKeys) {
            val (found, value) = get(k)
            if (found && !value.isNullOrBlank()) {
                return value.trim()
            }
        }
        return null
    }

    private fun isCorruptedOrInvalidatedKeyError(ex: Throwable): Boolean {
        var cur: Throwable? = ex
        while (cur != null) {
            if (cur is KeyPermanentlyInvalidatedException ||
                cur is UnrecoverableKeyException ||
                cur is KeyStoreException ||
                cur is InvalidKeyException
            ) {
                return true
            }
            cur = cur.cause
        }
        return false
    }

    private fun resetCorruptedKeySafely() {
        try {
            val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
            if (keyStore.containsAlias(KEY_ALIAS)) {
                keyStore.deleteEntry(KEY_ALIAS)
            }
        } catch (_: Throwable) {
        }
        try {
            prefs.edit().clear().commit()
        } catch (_: Throwable) {
        }
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry
        if (existing != null) {
            return existing.secretKey
        }
        val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        keyGen.init(spec)
        return keyGen.generateKey()
    }

    private fun encryptString(plain: String): String? {
        val secretKey = getOrCreateKey()
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        val iv = cipher.iv ?: return null
        val ct = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
        val ctB64 = Base64.encodeToString(ct, Base64.NO_WRAP)
        return "$PAYLOAD_PREFIX$ivB64:$ctB64"
    }

    private fun decryptString(payload: String): String? {
        if (!payload.startsWith(PAYLOAD_PREFIX)) return null
        val rest = payload.substring(PAYLOAD_PREFIX.length)
        val sep = rest.indexOf(':')
        if (sep <= 0 || sep >= rest.length - 1) return null
        val iv = Base64.decode(rest.substring(0, sep), Base64.NO_WRAP)
        val ct = Base64.decode(rest.substring(sep + 1), Base64.NO_WRAP)
        val secretKey = getOrCreateKey()
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
        val plainBytes = cipher.doFinal(ct)
        return String(plainBytes, Charsets.UTF_8)
    }
}
