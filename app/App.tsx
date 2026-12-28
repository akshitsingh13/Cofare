import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

const SERVER_URL = "http://192.168.29.253:3000";

type HealthResponse = {
  status: string;
};

export default function App() {
  const [status, setStatus] = useState<string>("Connecting...");

  useEffect(() => {
    async function checkHealth() {
      try {
        const res = await fetch(`${SERVER_URL}/health`);
        const data: HealthResponse = await res.json();
        setStatus(data.status);
      } catch (error) {
        setStatus("Cannot reach server");
      }
    }

    checkHealth();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.text}>{status}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: 24,
    fontWeight: "600",
  },
});
