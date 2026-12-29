package expo.modules.unponotificationlistener

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

/**
 * Puente nativo Expo Modules API entre UnpoFinancialNotificationService (Kotlin)
 * y la capa TypeScript de UNPO Finanzas.
 */
class UnpoNotificationListenerModule : Module() {

  companion object {
    @Volatile
    private var activeModuleRef: WeakReference<UnpoNotificationListenerModule>? = null

    fun emitLiveNotification(payload: Map<String, Any?>) {
      val module = activeModuleRef?.get() ?: return
      try {
        module.sendEvent(
          "onFinancialNotification",
          bundleOf(
            "id" to payload["id"],
            "notificationKey" to payload["notificationKey"],
            "packageName" to payload["packageName"],
            "title" to payload["title"],
            "text" to payload["text"],
            "subText" to payload["subText"],
            "postTime" to payload["postTime"],
            "contentHash" to payload["contentHash"],
            "isGroup" to payload["isGroup"]
          )
        )
      } catch (_: Throwable) {
        // Si el runtime JS no está listo, el evento ya quedó persistido en EncryptedNotificationStore
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("UnpoNotificationListener")

    Events("onFinancialNotification")

    OnCreate {
      activeModuleRef = WeakReference(this@UnpoNotificationListenerModule)
    }

    OnDestroy {
      if (activeModuleRef?.get() === this@UnpoNotificationListenerModule) {
        activeModuleRef = null
      }
    }

    Function("isSupported") {
      true
    }

    Function("isPermissionGranted") {
      val context = appContext.reactContext ?: return@Function false
      val enabledListeners = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: return@Function false

      val component = ComponentName(context, UnpoFinancialNotificationService::class.java)
      enabledListeners.contains(component.flattenToString()) ||
        enabledListeners.contains(context.packageName)
    }

    Function("isServiceConnected") {
      UnpoFinancialNotificationService.isConnected
    }

    Function("openPermissionSettings") {
      val context = appContext.reactContext ?: return@Function false
      try {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        true
      } catch (_: Throwable) {
        false
      }
    }

    Function("requestRebind") {
      val context = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        try {
          NotificationListenerService.requestRebind(
            ComponentName(context, UnpoFinancialNotificationService::class.java)
          )
          return@Function true
        } catch (_: Throwable) {
          return@Function false
        }
      }
      false
    }

    Function("setAllowedPackages") { packages: List<String> ->
      val context = appContext.reactContext ?: return@Function false
      EncryptedNotificationStore.setAllowedPackages(context, packages)
      true
    }

    Function("getAllowedPackages") {
      val context = appContext.reactContext ?: return@Function emptyList<String>()
      EncryptedNotificationStore.getAllowedPackages(context).toList()
    }

    AsyncFunction("getInstalledPackages") { candidatePackages: List<String> ->
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<String>()
      val pm = context.packageManager
      candidatePackages.filter { pkg ->
        try {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
          } else {
            @Suppress("DEPRECATION")
            pm.getPackageInfo(pkg, 0)
          }
          true
        } catch (_: Throwable) {
          false
        }
      }
    }

    AsyncFunction("getPendingNotifications") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      EncryptedNotificationStore.getPendingEvents(context)
    }

    AsyncFunction("acknowledgeNotifications") { ids: List<String> ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      EncryptedNotificationStore.acknowledgeEvents(context, ids)
      true
    }

    AsyncFunction("clearStoredNotifications") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      EncryptedNotificationStore.clearAll(context)
      true
    }
  }
}
