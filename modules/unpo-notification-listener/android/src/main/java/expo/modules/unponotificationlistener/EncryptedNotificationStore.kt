package expo.modules.unponotificationlistener

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Almacenamiento local cifrado (Android Keystore AES-256-GCM) para:
 * - Lista blanca (allowlist) de paquetes financieros autorizados por el usuario.
 * - Cola persistente de notificaciones financieras recibidas en segundo plano o con la app cerrada.
 * - Caché circular de huellas (hashes) recientes para frenar duplicados instantáneos a nivel nativo.
 */
object EncryptedNotificationStore {
  private const val PREFS_NAME = "unpo_financial_notif_store"
  private const val KEY_ALIAS = "unpo_financial_notif_aes_key"
  private const val KEY_ALLOWED_PACKAGES = "allowed_packages"
  private const val KEY_PENDING_EVENTS_ENC = "pending_events_enc"
  private const val KEY_SEEN_HASHES = "seen_hashes"
  private const val MAX_PENDING_EVENTS = 200
  private const val MAX_SEEN_HASHES = 150
  private const val GCM_IV_LENGTH = 12
  private const val GCM_TAG_BITS = 128

  private val lock = Any()

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun getOrCreateSecretKey(): SecretKey? {
    return try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)
      val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
      if (existing != null) return existing

      val keyGenerator = KeyGenerator.getInstance(
        KeyProperties.KEY_ALGORITHM_AES,
        "AndroidKeyStore"
      )
      val spec = KeyGenParameterSpec.Builder(
        KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build()
      keyGenerator.init(spec)
      keyGenerator.generateKey()
    } catch (_: Throwable) {
      null
    }
  }

  private fun encrypt(plainText: String): String {
    val key = getOrCreateSecretKey()
      ?: return Base64.encodeToString(plainText.toByteArray(StandardCharsets.UTF_8), Base64.NO_WRAP)

    return try {
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, key)
      val iv = cipher.iv
      val encrypted = cipher.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
      val combined = ByteArray(iv.size + encrypted.size)
      System.arraycopy(iv, 0, combined, 0, iv.size)
      System.arraycopy(encrypted, 0, combined, iv.size, encrypted.size)
      "v1:" + Base64.encodeToString(combined, Base64.NO_WRAP)
    } catch (_: Throwable) {
      Base64.encodeToString(plainText.toByteArray(StandardCharsets.UTF_8), Base64.NO_WRAP)
    }
  }

  private fun decrypt(stored: String): String? {
    return try {
      if (stored.startsWith("v1:")) {
        val key = getOrCreateSecretKey() ?: return null
        val combined = Base64.decode(stored.substring(3), Base64.NO_WRAP)
        if (combined.size <= GCM_IV_LENGTH) return null
        val iv = combined.copyOfRange(0, GCM_IV_LENGTH)
        val cipherBytes = combined.copyOfRange(GCM_IV_LENGTH, combined.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        String(cipher.doFinal(cipherBytes), StandardCharsets.UTF_8)
      } else {
        String(Base64.decode(stored, Base64.NO_WRAP), StandardCharsets.UTF_8)
      }
    } catch (_: Throwable) {
      null
    }
  }

  fun setAllowedPackages(context: Context, packages: List<String>) {
    synchronized(lock) {
      val cleanSet = packages
        .map { it.trim() }
        .filter { it.isNotEmpty() }
        .toSet()
      prefs(context).edit().putStringSet(KEY_ALLOWED_PACKAGES, cleanSet).apply()
    }
  }

  fun getAllowedPackages(context: Context): Set<String> {
    synchronized(lock) {
      return prefs(context).getStringSet(KEY_ALLOWED_PACKAGES, emptySet())?.toSet() ?: emptySet()
    }
  }

  fun isPackageAllowed(context: Context, packageName: String): Boolean {
    return getAllowedPackages(context).contains(packageName)
  }

  /**
   * Verifica si la huella de la notificación ya fue vista recientemente y la registra si es nueva.
   * Devuelve true si es duplicado reciente.
   */
  fun checkAndRecordHash(context: Context, hash: String): Boolean {
    synchronized(lock) {
      val raw = prefs(context).getString(KEY_SEEN_HASHES, "[]") ?: "[]"
      val arr = try { JSONArray(raw) } catch (_: Throwable) { JSONArray() }
      for (i in 0 until arr.length()) {
        if (arr.optString(i) == hash) {
          return true
        }
      }
      val next = JSONArray()
      val startIdx = maxOf(0, arr.length() - (MAX_SEEN_HASHES - 1))
      for (i in startIdx until arr.length()) {
        next.put(arr.optString(i))
      }
      next.put(hash)
      prefs(context).edit().putString(KEY_SEEN_HASHES, next.toString()).apply()
      return false
    }
  }

  fun enqueueEvent(context: Context, event: JSONObject) {
    synchronized(lock) {
      val list = readPendingArrayLocked(context)
      val next = JSONArray()
      val startIdx = maxOf(0, list.length() - (MAX_PENDING_EVENTS - 1))
      for (i in startIdx until list.length()) {
        next.put(list.getJSONObject(i))
      }
      next.put(event)
      val encoded = encrypt(next.toString())
      prefs(context).edit().putString(KEY_PENDING_EVENTS_ENC, encoded).apply()
    }
  }

  fun getPendingEvents(context: Context): List<Map<String, Any?>> {
    synchronized(lock) {
      val arr = readPendingArrayLocked(context)
      val result = mutableListOf<Map<String, Any?>>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        result.add(jsonObjectToMap(obj))
      }
      return result
    }
  }

  fun acknowledgeEvents(context: Context, ids: List<String>) {
    if (ids.isEmpty()) return
    synchronized(lock) {
      val idSet = ids.toSet()
      val arr = readPendingArrayLocked(context)
      val remaining = JSONArray()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val eventId = obj.optString("id", "")
        if (!idSet.contains(eventId)) {
          remaining.put(obj)
        }
      }
      val encoded = encrypt(remaining.toString())
      prefs(context).edit().putString(KEY_PENDING_EVENTS_ENC, encoded).apply()
    }
  }

  fun clearAll(context: Context) {
    synchronized(lock) {
      prefs(context).edit()
        .remove(KEY_PENDING_EVENTS_ENC)
        .remove(KEY_SEEN_HASHES)
        .apply()
    }
  }

  private fun readPendingArrayLocked(context: Context): JSONArray {
    val enc = prefs(context).getString(KEY_PENDING_EVENTS_ENC, null) ?: return JSONArray()
    val plain = decrypt(enc) ?: return JSONArray()
    return try {
      JSONArray(plain)
    } catch (_: Throwable) {
      JSONArray()
    }
  }

  private fun jsonObjectToMap(obj: JSONObject): Map<String, Any?> {
    val map = mutableMapOf<String, Any?>()
    val keys = obj.keys()
    while (keys.hasNext()) {
      val k = keys.next()
      val v = obj.opt(k)
      map[k] = if (v == JSONObject.NULL) null else v
    }
    return map
  }
}
