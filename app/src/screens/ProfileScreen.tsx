import { Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  onLogout: () => void;
};

export function ProfileScreen({ onLogout }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Profile</Text>
      <Pressable style={styles.logoutButton} onPress={onLogout}>
        <Text style={styles.logoutText}>Log out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  text: {
    fontSize: 24,
    fontWeight: "600",
    color: "#111827",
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
