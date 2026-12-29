import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { logAppError } from "@/services/error-logs.service";
import { Typography } from "./Typography";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Captura errores inesperados de renderizado en cualquier pantalla,
 * los guarda automáticamente en la tabla `app_error_logs` con fecha y pantalla,
 * y muestra una vista amigable para clientes reales con opción de reintentar.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    void logAppError({
      error,
      severity: "fatal",
      metadata: {
        componentStack: info.componentStack?.slice(0, 600),
      },
    });
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View className="flex-1 bg-surface-900 items-center justify-center px-6 gap-4">
          <View
            className="w-16 h-16 rounded-[20px] bg-danger-500/12 items-center justify-center"
            style={{ borderCurve: "continuous" }}
          >
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={32}
              color="#F04438"
            />
          </View>
          <View className="items-center gap-1.5 max-w-xs">
            <Typography variant="h2" className="text-center">
              Ocurrió un problema inesperado
            </Typography>
            <Typography variant="body" muted className="text-center">
              Ya registramos el inconveniente para resolverlo. Puedes intentar
              volver a cargar la pantalla.
            </Typography>
          </View>
          <Pressable
            onPress={this.handleReset}
            className="bg-primary-600 px-6 py-3 rounded-[14px] active:opacity-85"
            style={{ borderCurve: "continuous" }}
          >
            <Typography className="text-white font-semibold text-sm">
              Reintentar
            </Typography>
          </Pressable>
        </View>
      );
    }

    return this.props.children;
  }
}
