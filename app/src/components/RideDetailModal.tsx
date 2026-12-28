import { useRef } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { PublicRide } from "../api";

type Props = {
  ride: PublicRide | null;
  onClose: () => void;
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

export function RideDetailModal({ ride, onClose }: Props) {
  const mapRef = useRef<MapView | null>(null);

  if (!ride) return null;

  const pickup = { latitude: ride.pickupLat, longitude: ride.pickupLng };
  const drop = { latitude: ride.dropLat, longitude: ride.dropLng };

  function fitPins() {
    mapRef.current?.fitToCoordinates([pickup, drop], {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: false,
    });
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
            latitudeDelta:
              Math.max(Math.abs(pickup.latitude - drop.latitude) * 2, 0.02),
            longitudeDelta:
              Math.max(Math.abs(pickup.longitude - drop.longitude) * 2, 0.02),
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

          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeText}>Close</Text>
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
  closeButton: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
  },
  closeText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
});
