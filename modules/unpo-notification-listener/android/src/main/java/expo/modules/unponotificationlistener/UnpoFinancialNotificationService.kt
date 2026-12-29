package expo.modules.unponotificationlistener

import android.app.Notification
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.UUID

/**
 * Servicio nativo Android NotificationListenerService para UNPO Finanzas.
 *
 * Garantías de privacidad y rendimiento:
 * 1. Solo procesa paquetes incluidos explícitamente en la allowlist del usuario.
 * 2. Descarta notificaciones en curso (ongoing/foreground) y resúmenes de grupo (FLAG_GROUP_SUMMARY).
 * 3. Filtra en el dispositivo códigos OTP, 2FA y alertas de seguridad antes de guardar o emitir.
 * 4. Persiste los eventos cifrados con AES-256-GCM en EncryptedNotificationStore para no perder
 *    movimientos cuando UNPO está cerrada o en segundo plano.
 */
class UnpoFinancialNotificationService : NotificationListenerService() {

  companion object {
    @Volatile
    var isConnected: Boolean = false
      private set

    private val OTP_SENSITIVE_REGEX = Regex(
      pattern = "\\b(c[oó]digo\\s+de\\s+(verificaci[oó]n|seguridad|acceso|confirmaci[oó]n)|otp|token\\s+de\\s+seguridad|clave\\s+din[aá]mica|no\\s+compartas\\s+este\\s+c[oó]digo|pin\\s+de\\s+seguridad|2fa|c[oó]digo\\s+temporal)\\b",
      option = RegexOption.IGNORE_CASE
    )
  }

  override fun onListenerConnected() {
    super.onListenerConnected()
    isConnected = true
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    isConnected = false
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return

    val pkg = sbn.packageName ?: return
    // Nunca leer nuestras propias notificaciones ni apps no autorizadas por el usuario
    if (pkg == applicationContext.packageName) return
    if (!EncryptedNotificationStore.isPackageAllowed(applicationContext, pkg)) return

    val notification = sbn.notification ?: return
    val flags = notification.flags

    // Descartar notificaciones persistentes, servicios en primer plano y resúmenes agrupados
    val isOngoing = (flags and Notification.FLAG_ONGOING_EVENT) != 0
    val isForeground = (flags and Notification.FLAG_FOREGROUND_SERVICE) != 0
    val isGroupSummary = (flags and Notification.FLAG_GROUP_SUMMARY) != 0
    if (isOngoing || isForeground || isGroupSummary) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()

    val effectiveBody = if (bigText.length > text.length) bigText else text
    val combined = listOf(title, effectiveBody, subText)
      .filter { it.isNotEmpty() }
      .joinToString(" ")
      .trim()

    if (combined.isEmpty()) return

    // Filtro estricto anti-OTP / privacidad antes de persistir nada en disco
    if (OTP_SENSITIVE_REGEX.containsMatchIn(combined)) return

    val postTime = sbn.postTime
    // Ventana de 2 minutos para frenar re-publicaciones instantáneas del mismo aviso
    val twoMinuteBucket = postTime / 120_000L
    val contentHash = sha256(
      "$pkg|${title.lowercase()}|${effectiveBody.lowercase()}|$twoMinuteBucket"
    )

    if (EncryptedNotificationStore.checkAndRecordHash(applicationContext, contentHash)) {
      return
    }

    val eventId = "notif_${postTime}_${UUID.randomUUID().toString().substring(0, 8)}"
    val notificationKey = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
      sbn.key ?: "${pkg}:${sbn.id}"
    } else {
      "${pkg}:${sbn.id}"
    }

    val payload = JSONObject().apply {
      put("id", eventId)
      put("notificationKey", notificationKey)
      put("packageName", pkg)
      put("title", title)
      put("text", effectiveBody)
      put("subText", subText)
      put("postTime", postTime)
      put("contentHash", contentHash)
      put("isGroup", sbn.isGroup)
    }

    // 1. Persistir cifrado localmente (garantiza durabilidad si la app está cerrada)
    EncryptedNotificationStore.enqueueEvent(applicationContext, payload)

    // 2. Emitir en tiempo real hacia React Native si el módulo está activo
    UnpoNotificationListenerModule.emitLiveNotification(
      mapOf(
        "id" to eventId,
        "notificationKey" to notificationKey,
        "packageName" to pkg,
        "title" to title,
        "text" to effectiveBody,
        "subText" to subText,
        "postTime" to postTime,
        "contentHash" to contentHash,
        "isGroup" to sbn.isGroup
      )
    )
  }

  private fun sha256(input: String): String {
    return try {
      val digest = MessageDigest.getInstance("SHA-256")
      val bytes = digest.digest(input.toByteArray(StandardCharsets.UTF_8))
      bytes.joinToString("") { "%02x".format(it) }
    } catch (_: Throwable) {
      input.hashCode().toString()
    }
  }
}
