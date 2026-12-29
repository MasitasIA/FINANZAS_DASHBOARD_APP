import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { hapticLight, hapticSelection } from "@/lib/haptics";
import {
  Button,
  Card,
  PressableScale,
  SegmentedControl,
  Typography,
} from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";

const logoIcon = require("../assets/icon.png");

function translateFirebaseError(code?: string): string {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Correo o contraseña incorrectos.";
    case "auth/email-already-in-use":
      return "Ya existe una cuenta registrada con este correo.";
    case "auth/weak-password":
      return "La contraseña debe tener al menos 6 caracteres.";
    case "auth/invalid-email":
      return "El formato del correo electrónico no es válido.";
    case "auth/popup-closed-by-user":
      return "Se cerró la ventana de acceso con Google.";
    case "auth/unauthorized-domain":
      return "No se pudo iniciar sesión con Google en este navegador. Intenta con tu correo y contraseña.";
    default:
      return "No se pudo completar la autenticación. Intenta de nuevo.";
  }
}

export default function LoginScreen() {
  const { colors, isDark } = useAppTheme();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleEmailAuth = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg("Completa tu correo y contraseña.");
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      }
      router.replace("/(tabs)");
    } catch (err: any) {
      setErrorMsg(translateFirebaseError(err?.code));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    hapticLight();
    setErrorMsg(null);
    setInfoMsg(null);

    if (Platform.OS !== "web") {
      const cleanEmail = email.trim();
      if (cleanEmail) {
        try {
          await sendPasswordResetEmail(auth, cleanEmail);
          setInfoMsg(
            `Te enviamos un enlace a ${cleanEmail}. Crea una contraseña ahí para acceder a tu cuenta desde la aplicación.`,
          );
        } catch (err: any) {
          setErrorMsg(translateFirebaseError(err?.code));
        }
      } else {
        setInfoMsg(
          "Escribe tu Gmail arriba y toca '¿Olvidaste tu contraseña?' (o este botón) para asignarle una contraseña y entrar desde la app.",
        );
      }
      return;
    }

    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      router.replace("/(tabs)");
    } catch (err: any) {
      setErrorMsg(translateFirebaseError(err?.code));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleResetPassword = async () => {
    hapticSelection();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg("Escribe tu correo arriba para enviarte el enlace de recuperación.");
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg("Te enviamos un correo para restablecer tu contraseña.");
    } catch (err: any) {
      setErrorMsg(translateFirebaseError(err?.code));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-900">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 20,
            paddingVertical: 28,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="w-full max-w-md self-center my-auto gap-6">
            {/* ── Branding ───────────────────────────────────────── */}
            <View className="items-center gap-2.5">
              <View
                style={[
                  {
                    width: 68,
                    height: 68,
                    borderRadius: 18,
                    borderCurve: "continuous",
                    overflow: "hidden",
                    alignItems: "center",
                    justifyContent: "center",
                  },
                  getElevation("raised", isDark),
                ]}
              >
                <Image
                  source={logoIcon}
                  style={{ width: 68, height: 68 }}
                  resizeMode="cover"
                  accessibilityLabel="Logo de UNPO Finanzas"
                />
              </View>
              <Typography variant="h1" className="mt-1 text-center">
                UNPO Finanzas
              </Typography>
              <Typography variant="body" muted className="text-center max-w-xs">
                {mode === "login"
                  ? "Tu patrimonio, cuentas y metas en un solo lugar."
                  : "Crea tu cuenta personal gratuita en segundos."}
              </Typography>
            </View>

            {/* ── Selector Iniciar Sesión / Crear Cuenta ─────────── */}
            <SegmentedControl
              value={mode}
              onChange={(next) => {
                setMode(next);
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              options={[
                { value: "login", label: "Iniciar sesión" },
                { value: "register", label: "Crear cuenta" },
              ]}
            />

            {/* ── Formulario ─────────────────────────────────────── */}
            <Card variant="elevated" padding="lg" className="gap-4">
              <View className="gap-1.5">
                <Typography variant="label" muted>
                  Correo electrónico
                </Typography>
                <View
                  className="flex-row items-center gap-2.5 bg-surface-700/75 border border-surface-600/60 px-3.5 py-2.5 rounded-[14px]"
                  style={{ borderCurve: "continuous" }}
                >
                  <MaterialCommunityIcons
                    name="email-outline"
                    size={18}
                    color={colors.text.muted}
                  />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="tu@correo.com"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    className="flex-1 text-[15px] text-text-primary py-0.5"
                    style={{ fontFamily: "Inter_400Regular", minWidth: 0 }}
                  />
                </View>
              </View>

              <View className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <Typography variant="label" muted>
                    Contraseña
                  </Typography>
                  {mode === "login" && (
                    <Pressable onPress={handleResetPassword} hitSlop={8}>
                      <Typography
                        variant="caption"
                        className="text-primary-600 font-semibold"
                      >
                        ¿Olvidaste tu contraseña?
                      </Typography>
                    </Pressable>
                  )}
                </View>
                <View
                  className="flex-row items-center gap-2.5 bg-surface-700/75 border border-surface-600/60 px-3.5 py-2.5 rounded-[14px]"
                  style={{ borderCurve: "continuous" }}
                >
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={18}
                    color={colors.text.muted}
                  />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={colors.text.muted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    className="flex-1 text-[15px] text-text-primary py-0.5"
                    style={{ fontFamily: "Inter_400Regular", minWidth: 0 }}
                  />
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setShowPassword((v) => !v);
                    }}
                    hitSlop={8}
                    accessibilityLabel={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                  >
                    <MaterialCommunityIcons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color={colors.text.muted}
                    />
                  </Pressable>
                </View>
              </View>

              {errorMsg ? (
                <View
                  className="flex-row items-center gap-2 bg-danger-500/10 border border-danger-500/25 p-3 rounded-[12px]"
                  style={{ borderCurve: "continuous" }}
                >
                  <MaterialCommunityIcons
                    name="alert-circle-outline"
                    size={18}
                    color={colors.danger[500]}
                  />
                  <Typography className="text-xs text-danger-600 flex-1">
                    {errorMsg}
                  </Typography>
                </View>
              ) : null}

              {infoMsg ? (
                <View
                  className="flex-row items-center gap-2 bg-success-500/10 border border-success-500/25 p-3 rounded-[12px]"
                  style={{ borderCurve: "continuous" }}
                >
                  <MaterialCommunityIcons
                    name="check-circle-outline"
                    size={18}
                    color={colors.success[600]}
                  />
                  <Typography className="text-xs text-success-600 flex-1">
                    {infoMsg}
                  </Typography>
                </View>
              ) : null}

              <Button
                title={mode === "login" ? "Ingresar" : "Crear cuenta"}
                onPress={handleEmailAuth}
                loading={loading}
                className="mt-1"
              />
            </Card>

            {/* ── Acceso rápido con Google ───────────────────────── */}
            <View className="gap-3">
              <View className="flex-row items-center gap-3">
                <View className="flex-1 h-[1px] bg-surface-600/80" />
                <Typography variant="caption" muted>
                  o continúa con
                </Typography>
                <View className="flex-1 h-[1px] bg-surface-600/80" />
              </View>

              <PressableScale
                onPress={handleGoogleSignIn}
                disabled={googleLoading}
                scaleTo={0.97}
                className="flex-row items-center justify-center gap-2.5 bg-surface-800 border border-surface-600 py-3.5 px-4 rounded-[16px]"
                style={{ borderCurve: "continuous" }}
              >
                <MaterialCommunityIcons
                  name="google"
                  size={19}
                  color={colors.primary[600]}
                />
                <Typography className="font-semibold text-[14px] text-text-primary">
                  {googleLoading
                    ? "Conectando..."
                    : Platform.OS === "web"
                      ? "Continuar con Google"
                      : "Vincular contraseña a mi Gmail"}
                </Typography>
              </PressableScale>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
