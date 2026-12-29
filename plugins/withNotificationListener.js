const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Paquetes oficiales de billeteras y bancos argentinos declarados en <queries>
 * para permitir detección de apps instaladas en Android 11+ (API 30+)
 * sin requerir el permiso sensible QUERY_ALL_PACKAGES.
 */
const FINANCIAL_PACKAGES = [
  "com.mercadopago.wallet",
  "ar.com.bancar.uala",
  "com.naranjax.app",
  "com.tarjetanaranja.app",
  "com.bapro.cuentadni",
  "ar.com.bancoprovincia.cuentadni",
  "com.personal.pay",
  "com.brubank",
  "ar.com.bancoprovincia.bipmovil",
  "com.bna.bnamas",
  "com.bbva.nxt_argentina",
  "com.galicia.app",
  "ar.com.galicia.app",
  "com.santander.rio.mbanking",
  "ar.com.santander.rio.mbanking",
];

function withNotificationListener(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;

    // 1. Asegurar permiso RECEIVE_BOOT_COMPLETED para reconectar el servicio tras reinicio
    if (!Array.isArray(manifest["uses-permission"])) {
      manifest["uses-permission"] = [];
    }
    const bootPerm = "android.permission.RECEIVE_BOOT_COMPLETED";
    const hasBootPerm = manifest["uses-permission"].some(
      (p) => p?.$?.["android:name"] === bootPerm,
    );
    if (!hasBootPerm) {
      manifest["uses-permission"].push({
        $: { "android:name": bootPerm },
      });
    }

    // 2. Agregar bloque <queries> con los package names financieros oficiales
    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [{}];
    }
    if (!manifest.queries[0]) {
      manifest.queries[0] = {};
    }
    if (!Array.isArray(manifest.queries[0].package)) {
      manifest.queries[0].package = [];
    }

    const existing = new Set(
      manifest.queries[0].package
        .map((entry) => entry?.$?.["android:name"])
        .filter(Boolean),
    );

    for (const pkg of FINANCIAL_PACKAGES) {
      if (!existing.has(pkg)) {
        manifest.queries[0].package.push({
          $: { "android:name": pkg },
        });
      }
    }

    return modConfig;
  });
}

module.exports = withNotificationListener;
