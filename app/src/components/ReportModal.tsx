import { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { reportUser } from "../api";

type Props = {
  token: string;
  targetUser: { id: string; name: string } | null;
  onClose: () => void;
};

const QUICK_REASONS = [
  "Harassment",
  "Fake ride",
  "No show",
  "Spam",
  "Other",
];

export function ReportModal({ token, targetUser, onClose }: Props) {
  const [selectedReason, setSelectedReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!targetUser) return null;

  const finalReason =
    selectedReason === "Other"
      ? customReason.trim()
      : customReason.trim()
      ? `${selectedReason}: ${customReason.trim()}`
      : selectedReason;

  async function handleSubmit() {
    if (!targetUser) return;
    if (!finalReason) {
      Alert.alert("Reason required", "Please choose or type a reason.");
      return;
    }

    setSubmitting(true);
    try {
      await reportUser(token, targetUser.id, finalReason);
      Alert.alert("Report submitted", "Thank you. We saved your report.");
      setSelectedReason("");
      setCustomReason("");
      onClose();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not submit report."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <Text style={styles.title}>Report {targetUser.name}</Text>
        <Text style={styles.subtitle}>Why are you reporting this user?</Text>

        <View style={styles.reasonsList}>
          {QUICK_REASONS.map((reason) => (
            <Pressable
              key={reason}
              style={[
                styles.reasonChip,
                selectedReason === reason && styles.reasonChipSelected,
              ]}
              onPress={() => setSelectedReason(reason)}
            >
              <Text
                style={[
                  styles.reasonText,
                  selectedReason === reason && styles.reasonTextSelected,
                ]}
              >
                {reason}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Add details (optional, required for Other)..."
          value={customReason}
          onChangeText={setCustomReason}
          multiline
        />

        <View style={styles.actions}>
          <Pressable
            style={styles.cancelButton}
            onPress={() => {
              setSelectedReason("");
              setCustomReason("");
              onClose();
            }}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>

          <Pressable
            style={[styles.submitButton, submitting && styles.buttonDisabled]}
            disabled={submitting}
            onPress={handleSubmit}
          >
            <Text style={styles.submitText}>
              {submitting ? "Submitting..." : "Submit Report"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
    padding: 24,
    paddingTop: 60,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#111827",
  },
  subtitle: {
    fontSize: 14,
    color: "#6b7280",
  },
  reasonsList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginVertical: 4,
  },
  reasonChip: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  reasonChipSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  reasonText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "500",
  },
  reasonTextSelected: {
    color: "#ffffff",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: "top",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  cancelText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  submitButton: {
    flex: 1,
    backgroundColor: "#dc2626",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  submitText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
