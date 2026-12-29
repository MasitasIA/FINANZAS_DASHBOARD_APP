package expo.modules.unponotificationlistener

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService

/**
 * Tras un reinicio del dispositivo o actualización de la app, solicita al sistema
 * reconectar UnpoFinancialNotificationService si el usuario ya otorgó el permiso.
 */
class UnpoBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      val enabledListeners = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: return

      if (enabledListeners.contains(context.packageName)) {
        try {
          NotificationListenerService.requestRebind(
            ComponentName(context, UnpoFinancialNotificationService::class.java)
          )
        } catch (_: Throwable) {
          // El sistema re-vinculará automáticamente cuando sea posible
        }
      }
    }
  }
}
