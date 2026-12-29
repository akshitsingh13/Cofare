import { useEffect, useState } from "react";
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
  acceptJoinRequest,
  blockUser,
  CreatedRideWithRequests,
  formatPaise,
  rejectJoinRequest,
  updateRideFare,
} from "../api";
import { openRouteInGoogleMaps } from "../location";
import { ReportModal } from "./ReportModal";

type Props = {
  token: string;
  ride: CreatedRideWithRequests | null;
  onClose: () => void;
  onUpdated: () => void;
  onOpenChat: (joinRequestId: string) => void;
};

export function CreatorRideModal({
  token,
  ride,
  onClose,
  onUpdated,
  onOpenChat,
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fareInput, setFareInput] = useState("");
  const [savingFare, setSavingFare] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    if (!ride) return;
    setFareInput(
      ride.totalFare != null ? String(ride.totalFare / 100) : ""
    );
  }, [ride]);

  if (!ride) return null;

  async function handleSaveFare(clear: boolean) {
    if (!ride) return;
    let totalFarePaise: number | null = null;
    if (!clear) {
      const parsed = Number(fareInput.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        Alert.alert("Invalid fare", "Enter a valid fare amount in ₹.");
        return;
      }
      totalFarePaise = Math.round(parsed * 100);
    }

    setSavingFare(true);
    try {
      await updateRideFare(token, ride.id, totalFarePaise);
      onUpdated();
      onClose();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not update fare."
      );
    } finally {
      setSavingFare(false);
    }
  }

  async function handleAccept(requestId: string) {
    setBusyId(requestId);
    try {
      await acceptJoinRequest(token, requestId);
      onUpdated();
      onClose();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not accept request."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(requestId: string) {
    setBusyId(requestId);
    try {
      await rejectJoinRequest(token, requestId);
      onUpdated();
      onClose();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not reject request."
      );
    } finally {
      setBusyId(null);
    }
  }

  function handleBlock(target: { id: string; name: string }) {
    Alert.alert(
      `Block ${target.name}?`,
      "You will no longer see each other's rides, send requests, or chat.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block",
          style: "destructive",
          onPress: async () => {
            try {
              await blockUser(token, target.id);
              onUpdated();
              onClose();
            } catch (err) {
              Alert.alert(
                "Error",
                err instanceof Error ? err.message : "Could not block user."
              );
            }
          },
        },
      ]
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {ride.pickupName} → {ride.dropName}
          </Text>
          <Text style={styles.subtitle}>
            Status: {ride.status} • {ride.seats} seat(s) left
          </Text>
          <Pressable
            style={styles.mapsButton}
            onPress={() =>
              openRouteInGoogleMaps(
                ride.pickupLat,
                ride.pickupLng,
                ride.dropLat,
                ride.dropLng
              )
            }
          >
            <Text style={styles.mapsText}>Open in Google Maps</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.list}>
          <View style={styles.fareBox}>
            <Text style={styles.sectionTitle}>Fare Splitting</Text>
            {ride.fareSplit ? (
              <Text style={styles.statusText}>
                Total: <Text style={styles.bold}>{formatPaise(ride.fareSplit.totalFare)}</Text>{" "}
                ({ride.fareSplit.totalPeople} people) • Your share:{" "}
                <Text style={styles.bold}>
                  {formatPaise(ride.fareSplit.creatorSharePaise)}
                </Text>{" "}
                • Rider share:{" "}
                <Text style={styles.bold}>
                  {formatPaise(ride.fareSplit.riderSharePaise)}
                </Text>
              </Text>
            ) : (
              <Text style={styles.statusText}>Fare: Not specified</Text>
            )}

            <View style={styles.fareRow}>
              <TextInput
                style={styles.fareInput}
                placeholder="Total fare in ₹"
                value={fareInput}
                onChangeText={setFareInput}
                keyboardType="decimal-pad"
              />
              <Pressable
                style={[styles.fareSaveBtn, savingFare && styles.buttonDisabled]}
                disabled={savingFare}
                onPress={() => handleSaveFare(false)}
              >
                <Text style={styles.fareSaveText}>
                  {savingFare ? "..." : "Save"}
                </Text>
              </Pressable>
              {ride.totalFare != null && (
                <Pressable
                  style={[
                    styles.fareClearBtn,
                    savingFare && styles.buttonDisabled,
                  ]}
                  disabled={savingFare}
                  onPress={() => handleSaveFare(true)}
                >
                  <Text style={styles.fareClearText}>Clear</Text>
                </Pressable>
              )}
            </View>
          </View>

          <Text style={styles.sectionTitle}>Requests</Text>
          {ride.requests.length === 0 ? (
            <Text style={styles.emptyText}>No requests for this ride yet.</Text>
          ) : (
            ride.requests.map((reqItem) => (
              <View key={reqItem.id} style={styles.card}>
                <Text style={styles.userName}>
                  {reqItem.user.name}, {reqItem.user.age} ({reqItem.user.gender})
                </Text>
                <Text style={styles.statusText}>
                  Status: <Text style={styles.bold}>{reqItem.status}</Text>
                </Text>

                <View style={styles.actionRow}>
                  <Pressable
                    style={styles.chatButton}
                    onPress={() => {
                      onClose();
                      onOpenChat(reqItem.id);
                    }}
                  >
                    <Text style={styles.chatText}>Chat</Text>
                  </Pressable>

                  {(reqItem.status === "pending" ||
                    reqItem.status === "chatting") && (
                    <>
                      <Pressable
                        style={[
                          styles.acceptButton,
                          busyId === reqItem.id && styles.buttonDisabled,
                        ]}
                        disabled={busyId === reqItem.id}
                        onPress={() => handleAccept(reqItem.id)}
                      >
                        <Text style={styles.acceptText}>Accept</Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.rejectButton,
                          busyId === reqItem.id && styles.buttonDisabled,
                        ]}
                        disabled={busyId === reqItem.id}
                        onPress={() => handleReject(reqItem.id)}
                      >
                        <Text style={styles.rejectText}>Reject</Text>
                      </Pressable>
                    </>
                  )}
                </View>

                <View style={styles.safetyRow}>
                  <Pressable
                    onPress={() =>
                      setReportTarget({
                        id: reqItem.user.id,
                        name: reqItem.user.name,
                      })
                    }
                  >
                    <Text style={styles.safetyLink}>Report</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      handleBlock({
                        id: reqItem.user.id,
                        name: reqItem.user.name,
                      })
                    }
                  >
                    <Text style={styles.safetyDangerLink}>Block</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        <ReportModal
          token={token}
          targetUser={reportTarget}
          onClose={() => setReportTarget(null)}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  header: {
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  title: {
    fontSize: 19,
    fontWeight: "bold",
    color: "#111827",
  },
  subtitle: {
    fontSize: 13,
    color: "#6b7280",
    marginTop: 4,
  },
  list: {
    padding: 20,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 4,
  },
  emptyText: {
    color: "#6b7280",
    fontSize: 14,
  },
  card: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 14,
    backgroundColor: "#f9fafb",
    gap: 6,
  },
  userName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  statusText: {
    fontSize: 14,
    color: "#4b5563",
  },
  bold: {
    fontWeight: "700",
    color: "#111827",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  chatButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#111827",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  chatText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "600",
  },
  acceptButton: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  acceptText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  rejectButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#dc2626",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  rejectText: {
    color: "#dc2626",
    fontSize: 14,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  footer: {
    padding: 20,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  closeButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  closeText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  safetyRow: {
    flexDirection: "row",
    gap: 16,
    marginTop: 6,
  },
  safetyLink: {
    color: "#4b5563",
    fontSize: 13,
    fontWeight: "600",
  },
  safetyDangerLink: {
    color: "#dc2626",
    fontSize: 13,
    fontWeight: "600",
  },
  mapsButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#2563eb",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  mapsText: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "600",
  },
  fareBox: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 14,
    backgroundColor: "#f9fafb",
    gap: 8,
    marginBottom: 8,
  },
  fareRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  fareInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: "#ffffff",
  },
  fareSaveBtn: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  fareSaveText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
  },
  fareClearBtn: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  fareClearText: {
    color: "#111827",
    fontSize: 13,
    fontWeight: "600",
  },
});
