import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Region } from "react-native-maps";
import {
  CITY_RADIUS_KM,
  CityInfo,
  getDistanceKm,
  reverseGeocodeLocation,
} from "../location";

export type Coordinates = {
  latitude: number;
  longitude: number;
};

type Props = {
  visible: boolean;
  title: string;
  city: CityInfo;
  initialCoords: Coordinates | null;
  onCancel: () => void;
  onConfirm: (coords: Coordinates, suggestedName: string) => void;
};

export function MapPickerModal({
  visible,
  title,
  city,
  initialCoords,
  onCancel,
  onConfirm,
}: Props) {
  const startCoords = initialCoords ?? {
    latitude: city.latitude,
    longitude: city.longitude,
  };

  const [center, setCenter] = useState<Coordinates>(startCoords);
  const [placeName, setPlaceName] = useState<string>("Move map to pick spot");
  const [error, setError] = useState<string>("");
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!visible) return;
    const nextStart = initialCoords ?? {
      latitude: city.latitude,
      longitude: city.longitude,
    };
    setCenter(nextStart);
    setError("");
    lookupPlaceName(nextStart.latitude, nextStart.longitude);
  }, [visible, city.latitude, city.longitude, initialCoords]);

  async function lookupPlaceName(latitude: number, longitude: number) {
    const id = ++requestIdRef.current;
    setPlaceName("Finding place name...");
    try {
      const result = await reverseGeocodeLocation(latitude, longitude);
      if (requestIdRef.current === id) {
        setPlaceName(result.placeName);
      }
    } catch {
      if (requestIdRef.current === id) {
        setPlaceName("Selected location");
      }
    }
  }

  function handleRegionChangeComplete(region: Region) {
    setError("");
    const next = {
      latitude: region.latitude,
      longitude: region.longitude,
    };
    setCenter(next);
    lookupPlaceName(next.latitude, next.longitude);
  }

  function handleConfirm() {
    const distance = getDistanceKm(
      center.latitude,
      center.longitude,
      city.latitude,
      city.longitude
    );
    if (distance > CITY_RADIUS_KM) {
      setError(
        `This spot is outside ${city.name}. Please pick inside ${city.name}.`
      );
      return;
    }
    onConfirm(center, placeName);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>
            City: {city.name} — move the map under the pin
          </Text>
        </View>

        <View style={styles.mapWrapper}>
          <MapView
            style={styles.map}
            initialRegion={{
              latitude: startCoords.latitude,
              longitude: startCoords.longitude,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
            onRegionChangeComplete={handleRegionChangeComplete}
          />

          <View style={styles.centerPinWrapper} pointerEvents="none">
            <Text style={styles.centerPin}>📍</Text>
          </View>

          <View style={styles.placeCard}>
            <Text style={styles.placeLabel}>Selected Location</Text>
            <Text style={styles.placeName} numberOfLines={2}>
              {placeName}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        </View>

        <View style={styles.footer}>
          <Pressable style={styles.cancelButton} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>

          <Pressable style={styles.confirmButton} onPress={handleConfirm}>
            <Text style={styles.confirmText}>Confirm Location</Text>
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
    fontSize: 20,
    fontWeight: "bold",
    color: "#111827",
  },
  subtitle: {
    fontSize: 13,
    color: "#6b7280",
    marginTop: 2,
  },
  mapWrapper: {
    flex: 1,
    position: "relative",
  },
  map: {
    flex: 1,
  },
  centerPinWrapper: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -28,
  },
  centerPin: {
    fontSize: 36,
  },
  placeCard: {
    position: "absolute",
    top: 12,
    left: 16,
    right: 16,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  placeLabel: {
    fontSize: 11,
    color: "#6b7280",
    fontWeight: "600",
  },
  placeName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
    marginTop: 2,
  },
  error: {
    color: "#dc2626",
    fontSize: 12,
    marginTop: 4,
  },
  footer: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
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
  confirmButton: {
    flex: 2,
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  confirmText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
});
