import { useEffect, useRef, useState } from "react";
import { Animated, SafeAreaView, StyleSheet, Text } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { AuthResponse, AuthUser } from "./src/api";
import { SignUpScreen } from "./src/screens/SignUpScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { ForgotPasswordScreen } from "./src/screens/ForgotPasswordScreen";
import { CreateScreen } from "./src/screens/CreateScreen";
import { RidesScreen } from "./src/screens/RidesScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { BottomTabBar, TabName } from "./src/components/BottomTabBar";

const TOKEN_KEY = "cofare_token";
const USER_KEY = "cofare_user";

export default function App() {
  const [mode, setMode] = useState<"signup" | "login" | "forgot-password">(
    "signup"
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabName>("create");
  const [ridesRefreshKey, setRidesRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [activeTab, fadeAnim]);

  useEffect(() => {
    async function loadSession() {
      try {
        const savedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        const savedUser = await SecureStore.getItemAsync(USER_KEY);
        if (savedToken && savedUser) {
          setToken(savedToken);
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
    setActiveTab("create");
    setToken(auth.token);
    setUser(auth.user);
  }

  async function handleLogout() {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    setActiveTab("create");
    setMode("signup");
    setToken(null);
    setUser(null);
  }

  async function handleProfileUpdated(name: string, gender: string) {
    if (!user) return;
    const updatedUser: AuthUser = { ...user, name, gender };
    setUser(updatedUser);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(updatedUser));
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <Text>Loading...</Text>
        <StatusBar style="auto" />
      </SafeAreaView>
    );
  }

  if (user && token) {
    return (
      <SafeAreaView style={styles.mainContainer}>
        <Animated.View style={[styles.tabContent, { opacity: fadeAnim }]}>
          {activeTab === "create" && (
            <CreateScreen
              token={token}
              onRideCreated={() => {
                setRidesRefreshKey((prev) => prev + 1);
                setActiveTab("rides");
              }}
            />
          )}
          {activeTab === "rides" && (
            <RidesScreen
              token={token}
              currentUserId={user.id}
              refreshKey={ridesRefreshKey}
            />
          )}
          {activeTab === "profile" && (
            <ProfileScreen
              token={token}
              onProfileUpdated={handleProfileUpdated}
              onLogout={handleLogout}
            />
          )}
        </Animated.View>
        <BottomTabBar activeTab={activeTab} onSelectTab={setActiveTab} />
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
  mainContainer: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  tabContent: {
    flex: 1,
  },
});
