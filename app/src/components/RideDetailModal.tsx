import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import MapView, { Marker } from "react-native-maps";
import {
  askQuestionOnRide,
  blockUser,
  formatPaise,
  PublicRide,
  requestToJoinRide,
} from "../api";
import { openRouteInGoogleMaps } from "../location";
import { ReportModal } from "./ReportModal";

type Props = {
  token: string;
  ride: PublicRide | null;
  onClose: () => void;
  onRequestSent: () => void;
  onOpenChat: (joinRequestId: string) => void;
};

function padTwo(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateTimeRange(fromIso: string, toIso: string): string {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  const dateStr = `${padTwo(from.getDate())}-${padTwo(
    from.getMonth() + 1
  )}-${from.getFullYear()}`;
  const fromTime = `${padTwo(from.getHours())}:${padTwo(from.getMinutes())}`;
  const toTime = `${padTwo(to.getHours())}:${padTwo(to.getMinutes())}`;
  return fromTime === toTime
    ? `${dateStr} at ${fromTime}`
    : `${dateStr} • ${fromTime} - ${toTime}`;
}

export function RideDetailModal({
  token,
  ride,
  onClose,
  onRequestSent,
  onOpenChat,
}: Props) {
  const mapRef = useRef<MapView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [hasLocationPermission, setHasLocationPermission] = useState(false);

  useEffect(() => {
    if (!ride) return;
    Location.getForegroundPermissionsAsync()
      .then((perm) => setHasLocationPermission(perm.status === "granted"))
      .catch(() => setHasLocationPermission(false));
  }, [ride]);

  if (!ride) return null;

  const pickup = { latitude: ride.pickupLat, longitude: ride.pickupLng };
  const drop = { latitude: ride.dropLat, longitude: ride.dropLng };
  const existingStatus = ride.myRequestStatus;
  const canRequest =
    !existingStatus ||
    existingStatus === "withdrawn" ||
    existingStatus === "chatting";
  const canAsk = existingStatus !== "rejected";

  function fitPins() {
    mapRef.current?.fitToCoordinates([pickup, drop], {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: false,
    });
  }

  async function handleRequestToJoin() {
    if (!ride) return;
    setSubmitting(true);
    try {
      await requestToJoinRide(token, ride.id);
      Alert.alert("Request sent", "Status is now pending under My rides.");
      onRequestSent();
      onClose();
    } catch (err) {
      Alert.alert(
        "Could not request",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAskQuestion() {
    if (!ride) return;
    setSubmitting(true);
    try {
      const res = await askQuestionOnRide(token, ride.id);
      onRequestSent();
      onClose();
      onOpenChat(res.joinRequest.id);
    } catch (err) {
      Alert.alert(
        "Could not open chat",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleBlockCreator() {
    if (!ride) return;
    Alert.alert(
      `Block ${ride.creator.name}?`,
      "You will no longer see each other's rides, send requests, or chat.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block",
          style: "destructive",
          onPress: async () => {
            try {
              await blockUser(token, ride.creator.id);
              onRequestSent();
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
            {formatDateTimeRange(ride.departFrom, ride.departTo)}
          </Text>
        </View>

        <MapView
          ref={mapRef}
          style={styles.map}
          showsUserLocation={hasLocationPermission}
          initialRegion={{
            latitude: (pickup.latitude + drop.latitude) / 2,
            longitude: (pickup.longitude + drop.longitude) / 2,
            latitudeDelta: Math.max(
              Math.abs(pickup.latitude - drop.latitude) * 2,
              0.02
            ),
            longitudeDelta: Math.max(
              Math.abs(pickup.longitude - drop.longitude) * 2,
              0.02
            ),
          }}
          onMapReady={fitPins}
        >
          <Marker
            coordinate={pickup}
            title={`Pickup: ${ride.pickupName}`}
            pinColor="green"
          />
          <Marker
            coordinate={drop}
            title={`Drop: ${ride.dropName}`}
            pinColor="red"
          />
        </MapView>

        <View style={styles.details}>
          <Text style={styles.detailRow}>
            Vehicle: <Text style={styles.bold}>{ride.vehicle}</Text> • Seats
            left: <Text style={styles.bold}>{ride.seats}</Text>
          </Text>
          <Text style={styles.detailRow}>
            Creator:{" "}
            <Text style={styles.bold}>
              {ride.creator.name}, {ride.creator.age} ({ride.creator.gender})
            </Text>
          </Text>
          <Text style={styles.detailRow}>
            {ride.fareSplit ? (
              <>
                Fare:{" "}
                <Text style={styles.bold}>
                  {formatPaise(ride.fareSplit.totalFare)}
                </Text>{" "}
                • Rider share:{" "}
                <Text style={styles.bold}>
                  {formatPaise(ride.fareSplit.riderSharePaise)}
                </Text>{" "}
                ({ride.fareSplit.totalPeople} people)
              </>
            ) : (
              "Fare: Not specified"
            )}
          </Text>

          {ride.hasExactLocation === false && (
            <Text style={styles.approxNote}>
              Approximate area shown until your request is accepted.
            </Text>
          )}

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

          <View style={styles.buttonRow}>
            <Pressable
              style={[
                styles.askButton,
                (!canAsk || submitting) && styles.buttonDisabled,
              ]}
              disabled={!canAsk || submitting}
              onPress={handleAskQuestion}
            >
              <Text style={styles.askText}>
                {existingStatus === "chatting" || existingStatus === "pending"
                  ? "Open chat"
                  : "Ask a question"}
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.requestButton,
                (!canRequest || submitting) && styles.buttonDisabled,
              ]}
              disabled={!canRequest || submitting}
              onPress={handleRequestToJoin}
            >
              <Text style={styles.requestText}>
                {submitting
                  ? "Sending..."
                  : canRequest
                  ? "Request to join"
                  : `Status: ${existingStatus}`}
              </Text>
            </Pressable>
          </View>

          <View style={styles.safetyRow}>
            <Pressable onPress={() => setShowReport(true)}>
              <Text style={styles.safetyLink}>Report {ride.creator.firstName}</Text>
            </Pressable>
            <Pressable onPress={handleBlockCreator}>
              <Text style={styles.safetyDangerLink}>
                Block {ride.creator.firstName}
              </Text>
            </Pressable>
          </View>

          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        <ReportModal
          token={token}
          targetUser={
            showReport
              ? { id: ride.creator.id, name: ride.creator.name }
              : null
          }
          onClose={() => setShowReport(false)}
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
  map: {
    flex: 1,
  },
  details: {
    padding: 20,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    gap: 8,
  },
  detailRow: {
    fontSize: 15,
    color: "#374151",
  },
  bold: {
    fontWeight: "700",
    color: "#111827",
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  closeButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  closeText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  askButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#111827",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  askText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  requestButton: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  requestText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  safetyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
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
  approxNote: {
    fontSize: 12,
    color: "#6b7280",
  },
  mapsButton: {
    borderWidth: 1,
    borderColor: "#2563eb",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 2,
  },
  mapsText: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "600",
  },
});
