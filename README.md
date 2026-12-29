<!-- markdownlint-disable MD013 -->

# UNPO: Finanzas

**Tu plata, tus tarjetas, tus cuotas y tus metas — todo en un solo lugar, pensado para la economía argentina.**

Aplicación móvil multi-usuario de finanzas personales construida con **Expo (React Native)**, **módulo nativo Android en Kotlin**, **Firebase Authentication** y backend serverless en **Cloudflare Workers + D1**.

![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=for-the-badge&logo=react&logoColor=111)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Kotlin](https://img.shields.io/badge/Kotlin-Android%20Native-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white)
![Cloudflare Workers & D1](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![Firebase Auth](https://img.shields.io/badge/Firebase-Auth%20RS256-FFCA28?style=for-the-badge&logo=firebase&logoColor=111)
![Jest Tests](https://img.shields.io/badge/Jest-72%20Tests%20Passing-12B76A?style=for-the-badge&logo=jest&logoColor=white)

[Vista previa](#vista-previa) · [Descarga](#descarga) · [Funcionalidades](#qué-podés-hacer-con-unpo) · [Arquitectura y Stack](#arquitectura-y-stack-tecnológico) · [Seguridad](#seguridad-privacidad-y-precisión-financiera) · [Instalación](#cómo-levantar-el-proyecto)

---

## ¿Por qué existe UNPO?

Llevar las cuentas al día en Argentina tiene sus propias vueltas: varias billeteras virtuales, tarjetas de crédito con **cuotas sin interés (o con recargo)**, cierres y vencimientos que se pisan, gastos en **ARS, USD y EUR**, y cuentas compartidas con pareja o familia.

**UNPO Finanzas** nació para resolver exactamente eso sin planillas eternas ni apps genéricas pensadas para otros países: te muestra cuánta plata **realmente tenés disponible**, cuánto ya tenés **comprometido en tarjetas y cuotas futuras**, y hasta puede **leer automáticamente las notificaciones de tus bancos y billeteras en Android** para que no tengas que cargar cada compra a mano.

---

## Vista Previa

![Vista previa de UNPO Finanzas](docs/assets/DEMO.png)

---

## Descarga

| Plataforma        | Estado           | Descarga                                                                                                                                                                                                     |
| :---------------- | :--------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Android (APK)** | ✅ Disponible    | [![Descargar APK](https://img.shields.io/badge/Descargar%20APK-Última%20Versión-C8102E?style=flat-square&logo=android&logoColor=white)](https://github.com/MasitasIA/FINANZAS_DASHBOARD_APP/releases/latest) |
| **iOS**           | ❌ No disponible | Actualmente solo existe versión **APK para Android**.                                                                                                                                                        |

---

## Qué podés hacer con UNPO

### 1. Dashboard con visión real de tu patrimonio

- **Tarjeta principal de Patrimonio Neto** multimoneda (`ARS`, `USD`, `EUR`) con selector rápido, modo privacidad (`$ ••••••`) y accesos directos de un toque (_Gasto, Ingreso, Transferir, Nueva cuenta_).
- **Flujo del mes con variación MoM**: compará tus ingresos y gastos contra el mes anterior + gráfico de evolución de balance de los últimos 7 días.
- **Distribución de Fondos en 4 vías**:
  1. **Disponible**: plata líquida libre de deudas inmediatas.
  2. **Reservado**: ahorros asignados a tus metas activas.
  3. **Comprometido**: gastos fijos pendientes del mes + consumo devengado de tarjetas.
  4. **Cuotas futuras**: compromisos en cuotas pendientes mostrados como saldo negativo, junto al **patrimonio neto real tras descontar cuotas**.
- **Últimos movimientos, presupuestos, metas y próximos vencimientos** ordenados por prioridad, con widgets personalizables.

### 2. Lector inteligente de notificaciones financieras (Android nativo)

UNPO incluye un **módulo nativo propio escrito en Kotlin (`NotificationListenerService`)** integrado con Expo Modules API para detectar pagos, compras, débitos automáticos, transferencias, devoluciones, reintegros, rendimientos y rechazos de pago **incluso con la app cerrada**.

- **3 modalidades configurables por aplicación**:
  - **Automático**: registra directo el movimiento si supera el umbral de confianza y tiene categoría/cuenta asociada.
  - **Confirmación**: te lo deja en _Pendientes_ para aprobarlo o editarlo en un toque.
  - **Manual**: guarda solo la propuesta sin tocar tus saldos.
- **Aprendizaje de categorías**: cuando corregís la categoría de un comercio (ej. _Netflix → Suscripciones_, _YPF → Transporte_, _Carrefour → Alimentación_), UNPO recuerda esa regla para todas tus próximas compras.
- **Anti-duplicados multicapa**: detecta reintentos, notificaciones agrupadas y coincidencias con gastos cargados a mano sin bloquear dos compras legítimas distintas.
- **Rechazos protegidos**: si una tarjeta rechaza un pago, queda en el historial informativo sin descontarte plata del saldo.

#### Billeteras y bancos argentinos compatibles (por package name oficial)

| Aplicación                   | Tipo           | Identificador oficial Android (`packageName`)                  |
| :--------------------------- | :------------- | :------------------------------------------------------------- |
| **Mercado Pago**             | Billetera      | `com.mercadopago.wallet`                                       |
| **Ualá**                     | Billetera      | `ar.com.bancar.uala`                                           |
| **Naranja X**                | Billetera      | `com.naranjax.app` / `com.tarjetanaranja.app`                  |
| **Cuenta DNI**               | Billetera      | `com.bapro.cuentadni` / `ar.com.bancoprovincia.cuentadni`      |
| **Personal Pay**             | Billetera      | `com.personal.pay`                                             |
| **Brubank**                  | Banco digital  | `com.brubank`                                                  |
| **Banco Provincia (BIP)**    | Banco          | `ar.com.bancoprovincia.bipmovil`                               |
| **Banco Nación (BNA+)**      | Banco          | `com.bna.bnamas`                                               |
| **BBVA Argentina**           | Banco          | `com.bbva.nxt_argentina`                                       |
| **Banco Galicia**            | Banco          | `ar.com.galicia.app` / `com.galicia.app`                       |
| **Santander Argentina**      | Banco          | `com.santander.rio.mbanking`                                   |
| **Otras apps configurables** | Personalizable | Podés sumar cualquier otra app financiera desde Automatización |

### 3. Cuentas, Tarjetas de Crédito, Cuotas y Resúmenes

- **Cuentas y tarjetas diferenciadas**: cuentas corrientes, cajas de ahorro, efectivo, inversiones y tarjetas de crédito en múltiples monedas.
- **Límite real disponible**: calcula automáticamente `Límite − Deuda actual − Cuotas futuras pendientes`.
- **Compras en cuotas y simulador financiero**: registrá planes de cuotas y calculá el recargo financiero e interés implícito frente al precio de contado.
- **Resúmenes mensuales**: cerrá períodos de facturación y registrá pagos totales o parciales descontando automáticamente de la cuenta que elijas.
- **Ajuste de saldo auditable**: corregí el saldo de cualquier cuenta generando automáticamente el movimiento de ajuste contable.

### 4. Movimientos, Presupuestos Inteligentes y Metas de Ahorro

- **Historial mensual completo**: agrupación por fecha, búsqueda por concepto/nota/cuenta/categoría, filtros por tipo y cuenta, duplicación, edición, adjunto de comprobantes y sección separada para aportes a metas.
- **Presupuestos con alertas predictivas**: límites mensuales o semanales por categoría con barras animadas (`<80%` verde, `80–99%` amarillo, `≥100%` rojo), alertas de ritmo de gasto (_burn-rate_), detección de anomalías y sugerencias basadas en tus últimos 3 meses.
- **Metas de ahorro y cuentas compartidas (`UNPO-XXXX`)**: compartí cuentas o metas con códigos temporales de 24 horas, seguimiento de quién cargó cada movimiento y desglose exacto de cuánto aportó cada participante.

### 5. Calendario Financiero, Simulador 50/30/20 y Reportes

- **Calendario dual (Agenda + Grilla mensual)**: muestra vencimientos de servicios, ingresos recurrentes, cierres de tarjetas, pagos de resumen, cuotas del mes y **alerta de riesgo de saldo negativo proyectado**.
- **Simulador libre de presupuestos**: armá escenarios con tus ingresos y gastos en distintas monedas, importá tus fijos reales y comparalos con la regla **50/30/20** (sincronizado en la nube entre tus dispositivos).
- **Reportes Mensuales, Anuales y Proyección a futuro**: gráficos SVG nativos interactivos (dona, torta, barras y evolución), comparativa mes a mes y proyecciones a 3, 6, 12 y 24 meses con 3 escenarios (_Ritmo actual_, _Ahorrador_, _Prudente_).

### 6. Experiencia de usuario, Temas y Modo Offline

- **Design System propio**: superficies limpias estilo Apple/Linear en **Modo Claro y Oscuro + 6 paletas completas** (_Bermellón UNPO_, _Océano Azul_, _Bosque Esmeralda_, _Violeta Imperial_, _Ámbar Dorado_ y _Rosa Coral_) sincronizadas por usuario.
- **Microinteracciones cuidadas**: feedback háptico (`expo-haptics`), animaciones fluidas (`react-native-reanimated`), skeleton loaders, toasts globales, hojas modales unificadas y dígitos tabulares en todas las cifras.
- **Resiliencia Offline y Backups**: cola local de transacciones sin conexión con sincronización automática al volver la señal, exportación a **CSV (Excel)** y respaldo/restauración completa en **JSON**.
- **Monitoreo de errores + Panel de Administración**: registro automático de incidentes (con fecha, pantalla, plataforma y stack trace) en `app_error_logs` y panel exclusivo para administradores con KPIs, tendencia de 7 días, resolución y exportación.

---

## Arquitectura y Stack Tecnológico

```mermaid
flowchart TD
  subgraph Client["App UNPO (Expo SDK 58 · React Native · NativeWind v4)"]
    direction LR
    Kotlin["Módulo Nativo Android (Kotlin) - NotificationListener + AES-256-GCM"] -->|"Allowlist + Eventos"| UI["Pantallas Expo Router + Design System"]
    UI --> State["TanStack Query v5 + Zustand v5"]
    State --> Offline["Cola Offline + AsyncStorage"]
  end

  Firebase["Firebase Auth - Email/Password + Google (JWT RS256)"]

  subgraph Backend["Backend Serverless (Cloudflare Edge)"]
    direction LR
    Worker["Cloudflare Worker REST API - Rate Limit · Anti-XSS · RLS · Cron"] -->|"SQL parametrizado"| D1[("Cloudflare D1 (SQLite) - Centavos enteros + Triggers RLS")]
  end

  UI -->|"Login & ID Token"| Firebase
  State -->|"HTTPS + Bearer JWT"| Worker
  Worker -->|"Verifica JWT RS256 (JWKS)"| Firebase
```

### ¿Qué tecnologías usamos y por qué?

| Capa                      | Tecnología                                                           | Rol en UNPO                                                                                                                       |
| :------------------------ | :------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| **App Móvil**             | **Expo SDK 58** + **React Native 0.88** + **TypeScript (strict)**    | Base de código unificada con tipado estricto y compilación nativa con EAS.                                                        |
| **Navegación**            | **Expo Router v4**                                                   | Enrutamiento basado en archivos con tabs personalizables, modales nativos y sidebar deslizable.                                   |
| **Estilos y Temas**       | **NativeWind v4** (Tailwind CSS) + CSS Variables en runtime          | Design System cohesivo con 6 paletas completas en claro/oscuro sin duplicar estilos.                                              |
| **Animaciones y Tacto**   | **React Native Reanimated** + **Gesture Handler** + **Expo Haptics** | Transiciones fluidas, barras de progreso animadas, skeletons y feedback háptico nativo.                                           |
| **Módulo Nativo Android** | **Kotlin** + **Expo Modules API** + **Config Plugin**                | `NotificationListenerService` real, cifrado con Android Keystore y reconexión tras reinicio (`BOOT_COMPLETED`).                   |
| **Gráficos**              | **react-native-svg**                                                 | Gráficos nativos livianos (dona, torta, barras agrupadas y líneas suaves con tooltips) sin dependencias pesadas.                  |
| **Estado**                | **TanStack Query v5** (servidor) + **Zustand v5** (UI/local)         | Caché inteligente, reintentos, soporte offline y separación clara entre datos remotos y estado visual.                            |
| **Autenticación**         | **Firebase Authentication v13**                                      | Registro/login con Email y Google; el Worker valida criptográficamente el JWT RS256 contra Google JWKS.                           |
| **Backend y DB**          | **Cloudflare Workers** + **Cloudflare D1 (SQLite)**                  | API serverless en el edge de baja latencia con triggers SQLite, cron de recurrentes y costo casi cero.                            |
| **Calidad y Testing**     | **Jest 30** + **`jest-expo`** + **ESLint**                           | **9 suites y 72 tests unitarios** cubriendo aritmética en centavos, métricas, presupuestos, seguridad y lector de notificaciones. |

---

## Seguridad, Privacidad y Precisión Financiera

- **Precisión monetaria en centavos enteros (`INTEGER`)**: toda la matemática financiera (saldos, patrimonio, cuotas, presupuestos y resúmenes) opera en centavos enteros (`src/utils/money.ts` y `src/utils/financial-metrics.ts`), evitando errores de redondeo de punto flotante (`0.1 + 0.2 !== 0.3`).
- **Aislamiento multi-usuario (Row-Level Security)**: cada consulta del Worker y cada trigger de D1 valida pertenencia por `user_id` o membresía explícita en `shared_members`.
- **Protección de la API**: verificación JWT RS256, rate limiting en dos niveles (por IP pre-auth y por usuario en lecturas/escrituras), sanitización anti-XSS, límite de payload JSON (16 KB) y cabeceras HTTP de seguridad (`CSP`, `HSTS`, `X-Frame-Options`).
- **Privacidad en el lector de notificaciones Android**:
  - Procesamiento **100% local en el dispositivo** (no se envían textos completos de notificaciones a servidores externos ni a APIs de IA).
  - **Lista blanca estricta en Kotlin**: el servicio ignora inmediatamente cualquier app que no hayas autorizado.
  - **Filtro anti-OTP y seguridad**: descarta códigos de verificación, claves dinámicas, alertas de login y promociones antes de persistir nada.
  - **Cifrado en reposo**: la cola local pendiente se cifra con **AES-256-GCM en Android Keystore**, y podés borrar el historial o revocar el permiso en cualquier momento.

---

## Estructura del Proyecto

```text
finanzas_dashboard/
├── app/                                 # Pantallas (Expo Router)
│   ├── _layout.tsx                      # Root layout: Auth, Theme, ErrorBoundary, Toasts, Procesadores
│   ├── login.tsx                        # Inicio de sesión y registro
│   ├── (tabs)/                          # Pantallas principales y del Sidebar
│   │   ├── index.tsx                    # Dashboard principal (Patrimonio, Flujo, 4 vías, Widgets)
│   │   ├── accounts.tsx                 # Cuentas bancarias, billeteras y tarjetas
│   │   ├── activity.tsx                 # Historial mensual, búsqueda y filtros
│   │   ├── automation.tsx               # Automatización de movimientos (lector Android)
│   │   ├── budgets.tsx                  # Presupuestos inteligentes y alertas burn-rate
│   │   ├── calendar.tsx                 # Calendario financiero y proyección de liquidez
│   │   ├── categories.tsx               # Gestión de categorías personalizadas
│   │   ├── goals.tsx                    # Metas de ahorro
│   │   ├── networth.tsx                 # Patrimonio e inversiones
│   │   ├── reports.tsx                  # Reportes mensuales, anuales y proyecciones
│   │   └── simulator.tsx                # Simulador libre 50/30/20
│   ├── accounts/[id].tsx & new.tsx      # Detalle de cuenta, cuotas, resúmenes y alta
│   ├── goals/[id].tsx & new.tsx         # Detalle de meta compartida y alta
│   ├── transaction/new.tsx              # Alta de gasto, ingreso, transferencia o cuotas
│   ├── recurring/index.tsx              # Gastos e ingresos automáticos (fijos y variables)
│   └── admin/errors.tsx                 # Panel de errores global (solo administradores)
├── modules/
│   └── unpo-notification-listener/      # Módulo nativo Android en Kotlin (NotificationListenerService + AES-GCM)
├── plugins/
│   └── withNotificationListener.js      # Expo Config Plugin (<queries> Android 11+ y BOOT_COMPLETED)
├── src/
│   ├── automation/                      # Parser monetario, adaptadores bancarios, clasificador y deduplicador
│   ├── components/                      # Design System (ui/), navegación, tarjetas, modales y procesadores
│   ├── hooks/                           # Hooks de TanStack Query por dominio
│   ├── lib/                             # Cliente API, Firebase, notificaciones locales y haptics
│   ├── services/                        # Capa de servicios HTTP, backup JSON/CSV y registro de errores
│   ├── store/                           # Stores Zustand (tema, simulador, cola offline, automatización, toasts)
│   ├── theme/                           # Paletas claro/oscuro, tokens de diseño y ThemeProvider
│   └── utils/                           # Aritmética en centavos, métricas, proyecciones y tests Jest
├── worker/                              # Backend Cloudflare Worker (auth RS256, RLS, rutas REST y cron)
└── schema.sql                           # Esquema completo de Cloudflare D1 (tablas, índices y triggers)
```

---

## Cómo levantar el proyecto

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/MasitasIA/FINANZAS_DASHBOARD_APP.git
cd FINANZAS_DASHBOARD_APP
npm install
```

### 2. Configurar variables de entorno

Copiá el archivo de ejemplo y completá tus credenciales de Firebase y la URL del Worker:

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_API_URL=https://finanzas-worker.tu-subdominio.workers.dev
EXPO_PUBLIC_FIREBASE_API_KEY=...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...
EXPO_PUBLIC_FIREBASE_PROJECT_ID=...
```

### 3. Inicializar Cloudflare D1 y desplegar el Worker

```bash
npx wrangler login
npm run d1:init          # Aplica schema.sql en la base remota D1
npm run worker:deploy    # Despliega la API en Cloudflare Workers
```

### 4. Ejecutar en local

```bash
npm run web              # Vista local en navegador para desarrollo
npx expo start --clear   # Metro bundler para desarrollo móvil
```

### 5. Compilar APK Android y publicar actualizaciones

**Build nativo Android** (necesario cuando se agregan módulos nativos como Kotlin, haptics o Reanimated):

```bash
npx eas-cli build --profile production --platform android
```

**Actualización OTA** (solo cambios de JS/UI sin nuevos módulos nativos):

```bash
npx eas-cli update --channel production --message "Descripción de la mejora"
```

---

## Scripts y Verificación

```bash
npm test                 # Corre las 9 suites (72 tests unitarios con Jest)
npx tsc --noEmit         # Chequeo estricto de TypeScript
npx expo lint            # Linter oficial de Expo / React Compiler
npm run worker:dev       # Levanta el Worker localmente con Wrangler
npm run worker:deploy    # Despliega el backend a Cloudflare Workers
npm run d1:init          # Aplica schema.sql en Cloudflare D1 remoto
npm run d1:init:local    # Aplica schema.sql en D1 local
```

---

## Roadmap Visual

```mermaid
flowchart LR
  F1["Fase 1 · Completada - Base Financiera: Cuentas, Tarjetas, Cuotas, Metas, Calendario, Simulador"]
  F2["Fase 2 · Completada - Experiencia y Auto: Rediseño UI/UX, 6 Temas, Lector Android, Panel Errores"]
  F3["Fase 3 · Próximo - Cotizaciones históricas USD/EUR, Importar PDF/CSV, Reportes PDF"]
  F4["Fase 4 · Futuro - Widgets nativos de inicio, Más bancos LATAM, Multi-perfil"]

  F1 --> F2 --> F3 --> F4

  style F1 fill:#059669,stroke:#047857,color:#ffffff
  style F2 fill:#059669,stroke:#047857,color:#ffffff
  style F3 fill:#C8102E,stroke:#A50D26,color:#ffffff
  style F4 fill:#334155,stroke:#1E293B,color:#ffffff
```

| Fase                                      | Estado         | Hitos clave                                                                                                                                            |
| :---------------------------------------- | :------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fase 1 — Base Financiera**              | ✅ Completada  | Aritmética exacta en centavos, cuentas multimoneda, tarjetas con cuotas y resúmenes, metas compartidas (`UNPO-XXXX`), calendario y simulador 50/30/20. |
| **Fase 2 — Experiencia y Automatización** | ✅ Completada  | Design System renovado (claro/oscuro + 6 paletas), lector inteligente de notificaciones Android, registro de errores en D1 y panel de administración.  |
| **Fase 3 — Reportes e Importación**       | 🚀 Próxima     | Conversión automática con cotizaciones históricas USD/EUR, importación de resúmenes bancarios en PDF/CSV y exportación de reportes en PDF.             |
| **Fase 4 — Expansión Móvil**              | 🔮 Planificada | Widgets nativos de saldo disponible y carga rápida en la pantalla de inicio, más adaptadores para bancos de LATAM.                                     |

---

## Licencia

Este proyecto está distribuido bajo la **Licencia MIT**. Consultá el archivo [LICENSE](LICENSE) para más detalles.
