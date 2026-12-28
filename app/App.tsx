import { useEffect, useState } from "react";
import { Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { AuthResponse, AuthUser } from "./src/api";
import { SignUpScreen } from "./src/screens/SignUpScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { ForgotPasswordScreen } from "./src/screens/ForgotPasswordScreen";

const TOKEN_KEY = "cofare_token";
const USER_KEY = "cofare_user";

export default function App() {
  const [mode, setMode] = useState<"signup" | "login" | "forgot-password">(
    "signup"
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadSession() {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        const savedUser = await SecureStore.getItemAsync(USER_KEY);
        if (token && savedUser) {
          setUser(JSON.parse(savedUser) as AuthUser);
        }
      } catch {
        // Ignore corrupted session data and start logged out
      } finally {
        setLoading(false);
      }
    }

    loadSession();
  }, []);

  async function handleAuthSuccess(auth: AuthResponse) {
    await SecureStore.setItemAsync(TOKEN_KEY, auth.token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(auth.user));
    setUser(auth.user);
  }

  async function handleLogout() {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    setUser(null);
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <Text>Loading...</Text>
        <StatusBar style="auto" />
      </SafeAreaView>
    );
  }

  if (user) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loggedInBox}>
          <Text style={styles.welcome}>Welcome, {user.name}!</Text>
          <Pressable style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>
        <StatusBar style="auto" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {mode === "signup" && (
        <SignUpScreen
          onSuccess={handleAuthSuccess}
          onSwitchToLogin={() => setMode("login")}
        />
      )}
      {mode === "login" && (
        <LoginScreen
          onSuccess={handleAuthSuccess}
          onSwitchToSignUp={() => setMode("signup")}
          onForgotPassword={() => setMode("forgot-password")}
        />
      )}
      {mode === "forgot-password" && (
        <ForgotPasswordScreen
          onSuccess={handleAuthSuccess}
          onBackToLogin={() => setMode("login")}
        />
      )}
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
    justifyContent: "center",
  },
  loggedInBox: {
    padding: 24,
    alignItems: "center",
    gap: 16,
  },
  welcome: {
    fontSize: 24,
    fontWeight: "bold",
  },
  logoutButton: {
    backgroundColor: "#111827",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  logoutText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
