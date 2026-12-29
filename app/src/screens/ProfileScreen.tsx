import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  changeMyPassword,
  fetchMyProfile,
  MyProfile,
  updateMyProfile,
} from "../api";

type Props = {
  token: string;
  onProfileUpdated: (name: string, gender: string) => void;
  onLogout: () => void;
};

const GENDERS = ["Male", "Female", "Other"];

export function ProfileScreen({
  token,
  onProfileUpdated,
  onLogout,
}: Props) {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Edit profile modal state
  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState("");
  const [editGender, setEditGender] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Change password modal state
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoadError("");
    setLoading(true);
    try {
      const res = await fetchMyProfile(token);
      setProfile(res.profile);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not load profile."
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  function openEditModal() {
    if (!profile) return;
    setEditName(profile.name);
    setEditGender(profile.gender);
    setEditError("");
    setShowEdit(true);
  }

  async function handleSaveEdit() {
    setEditError("");
    if (!editName.trim()) {
      setEditError("Name cannot be empty.");
      return;
    }
    if (!GENDERS.includes(editGender)) {
      setEditError("Select a valid gender.");
      return;
    }

    setSavingEdit(true);
    try {
      const res = await updateMyProfile(token, {
        name: editName.trim(),
        gender: editGender,
      });
      setProfile(res.profile);
      onProfileUpdated(res.profile.name, res.profile.gender);
      setShowEdit(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Could not update profile."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  function openPasswordModal() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
    setShowPassword(true);
  }

  async function handleChangePassword() {
    setPasswordError("");
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      await changeMyPassword(token, { currentPassword, newPassword });
      setShowPassword(false);
      Alert.alert("Success", "Your password has been updated.");
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Could not change password."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Profile</Text>

      {loading ? (
        <Text style={styles.loadingText}>Loading profile...</Text>
      ) : loadError ? (
        <View style={styles.card}>
          <Text style={styles.error}>{loadError}</Text>
          <Pressable style={styles.secondaryButton} onPress={loadProfile}>
            <Text style={styles.secondaryText}>Retry</Text>
          </Pressable>
        </View>
      ) : profile ? (
        <View style={styles.card}>
          <Text style={styles.label}>Name</Text>
          <Text style={styles.value}>{profile.name}</Text>

          <Text style={styles.label}>Gender</Text>
          <Text style={styles.value}>{profile.gender}</Text>

          <Text style={styles.label}>Age</Text>
          <Text style={styles.value}>{profile.age}</Text>

          <Text style={styles.label}>Phone Number (visible only to you)</Text>
          <Text style={styles.value}>{profile.phoneNumber}</Text>
        </View>
      ) : null}

      <Pressable style={styles.secondaryButton} onPress={openEditModal}>
        <Text style={styles.secondaryText}>Edit profile</Text>
      </Pressable>

      <Pressable style={styles.secondaryButton} onPress={openPasswordModal}>
        <Text style={styles.secondaryText}>Change password</Text>
      </Pressable>

      <Pressable style={styles.logoutButton} onPress={onLogout}>
        <Text style={styles.logoutText}>Log out</Text>
      </Pressable>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEdit}
        animationType="slide"
        onRequestClose={() => setShowEdit(false)}
      >
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>Edit Profile</Text>
          {editError ? <Text style={styles.error}>{editError}</Text> : null}

          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            value={editName}
            onChangeText={setEditName}
            placeholder="Your name"
          />

          <Text style={styles.label}>Gender</Text>
          <View style={styles.genderRow}>
            {GENDERS.map((option) => (
              <Pressable
                key={option}
                style={[
                  styles.genderButton,
                  editGender === option && styles.genderButtonSelected,
                ]}
                onPress={() => setEditGender(option)}
              >
                <Text
                  style={[
                    styles.genderText,
                    editGender === option && styles.genderTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.modalActions}>
            <Pressable
              style={styles.modalCancel}
              onPress={() => setShowEdit(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </Pressable>

            <Pressable
              style={[styles.modalSave, savingEdit && styles.buttonDisabled]}
              disabled={savingEdit}
              onPress={handleSaveEdit}
            >
              <Text style={styles.modalSaveText}>
                {savingEdit ? "Saving..." : "Save"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        visible={showPassword}
        animationType="slide"
        onRequestClose={() => setShowPassword(false)}
      >
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>Change Password</Text>
          {passwordError ? (
            <Text style={styles.error}>{passwordError}</Text>
          ) : null}

          <Text style={styles.label}>Current Password</Text>
          <TextInput
            style={styles.input}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Enter current password"
            secureTextEntry
          />

          <Text style={styles.label}>New Password (min 8 characters)</Text>
          <TextInput
            style={styles.input}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="At least 8 characters"
            secureTextEntry
          />

          <Text style={styles.label}>Confirm New Password</Text>
          <TextInput
            style={styles.input}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-type new password"
            secureTextEntry
          />

          <View style={styles.modalActions}>
            <Pressable
              style={styles.modalCancel}
              onPress={() => setShowPassword(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </Pressable>

            <Pressable
              style={[
                styles.modalSave,
                savingPassword && styles.buttonDisabled,
              ]}
              disabled={savingPassword}
              onPress={handleChangePassword}
            >
              <Text style={styles.modalSaveText}>
                {savingPassword ? "Updating..." : "Update"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingTop: 52,
    paddingBottom: 110,
    gap: 12,
    backgroundColor: "#ffffff",
    flexGrow: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 4,
  },
  loadingText: {
    color: "#6b7280",
    fontSize: 15,
  },
  card: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 16,
    backgroundColor: "#f9fafb",
    gap: 4,
    marginBottom: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6b7280",
    marginTop: 8,
  },
  value: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#111827",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  logoutButton: {
    backgroundColor: "#dc2626",
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  logoutText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#ffffff",
    padding: 24,
    paddingTop: 60,
    gap: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 8,
  },
  error: {
    color: "#dc2626",
    fontSize: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  genderRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  genderButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  genderButtonSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  genderText: {
    color: "#111827",
    fontWeight: "500",
  },
  genderTextSelected: {
    color: "#ffffff",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  modalCancel: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  modalCancelText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  modalSave: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  modalSaveText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
