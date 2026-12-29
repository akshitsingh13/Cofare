import { useRef, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { PublicRide, requestToJoinRide } from "../api";

type Props = {
  token: string;
  ride: PublicRide | null;
  onClose: () => void;
  onRequestSent: () => void;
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
}: Props) {
  const mapRef = useRef<MapView | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!ride) return null;

  const pickup = { latitude: ride.pickupLat, longitude: ride.pickupLng };
  const drop = { latitude: ride.dropLat, longitude: ride.dropLng };
  const existingStatus = ride.myRequestStatus;
  const canRequest = !existingStatus || existingStatus === "withdrawn";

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

          <View style={styles.buttonRow}>
            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeText}>Close</Text>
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
        </View>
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
    flex: 1,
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
  requestButton: {
    flex: 2,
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
});
