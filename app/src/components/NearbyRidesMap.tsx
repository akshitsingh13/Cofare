import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import Slider from "@react-native-community/slider";
import MapView, { Circle, Marker } from "react-native-maps";
import { fetchFindRides, PublicRide } from "../api";
import { getFastCurrentPosition } from "../location";
import { Coordinates } from "./MapPickerModal";

type Props = {
  token: string;
  onSelectRide: (ride: PublicRide) => void;
};

export function NearbyRidesMap({ token, onSelectRide }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [radiusKm, setRadiusKm] = useState(2);
  const [scannedRides, setScannedRides] = useState<PublicRide[]>([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!expanded) return;

    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function startWatching() {
      setError("");
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== "granted") {
          if (!cancelled) {
            setError("Location permission needed to show nearby circle.");
          }
          return;
        }

        const initial = await getFastCurrentPosition((fresh) => {
          if (!cancelled) setUserCoords(fresh);
        });
        if (!cancelled && initial) {
          setUserCoords(initial);
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 10,
          },
          (pos) => {
            if (!cancelled) {
              setUserCoords({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              });
            }
          }
        );
      } catch {
        if (!cancelled) {
          setError("Could not track your location.");
        }
      }
    }

    startWatching();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [expanded]);

  function handleSliderChange(value: number) {
    setRadiusKm(value);
    // Clear active rides whenever slider changes until user presses Scan again
    setScannedRides([]);
    setHasScanned(false);
  }

  async function handleScan() {
    if (!userCoords) {
      setError("Waiting for your location...");
      return;
    }

    setError("");
    setScanning(true);
    try {
      const res = await fetchFindRides(token, {
        pickupLat: userCoords.latitude,
        pickupLng: userCoords.longitude,
        radiusKm,
      });
      setScannedRides(res.rides);
      setHasScanned(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <View style={styles.container}>
      <Pressable
        style={styles.headerBtn}
        onPress={() => setExpanded((prev) => !prev)}
      >
        <Text style={styles.headerText}>
          {expanded ? "Nearby Rides Map" : "Nearby Rides Map (tap to open)"}
        </Text>
        <Text style={styles.toggleText}>
          {expanded ? "Minimize ▲" : "Expand ▼"}
        </Text>
      </Pressable>

      {expanded && (
        <View style={styles.body}>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {userCoords ? (
            <MapView
              style={styles.map}
              showsUserLocation
              region={{
                latitude: userCoords.latitude,
                longitude: userCoords.longitude,
                latitudeDelta: Math.max((radiusKm / 111) * 2.6, 0.02),
                longitudeDelta: Math.max((radiusKm / 111) * 2.6, 0.02),
              }}
            >
              <Circle
                center={userCoords}
                radius={radiusKm * 1000}
                strokeColor="rgba(37, 99, 235, 0.8)"
                fillColor="rgba(37, 99, 235, 0.12)"
                strokeWidth={2}
              />

              {/* Pickup-only approximate markers with creator's gender */}
              {scannedRides.map((ride) => (
                <Marker
                  key={ride.id}
                  coordinate={{
                    latitude: ride.pickupLat,
                    longitude: ride.pickupLng,
                  }}
                  title={`${ride.pickupName} (${ride.creator.gender})`}
                  description={`${ride.vehicle} • ${ride.seats} seat(s) — tap for details`}
                  onCalloutPress={() => onSelectRide(ride)}
                />
              ))}
            </MapView>
          ) : (
            <View style={styles.loadingMap}>
              <Text style={styles.loadingText}>Getting your location...</Text>
            </View>
          )}

          <View style={styles.controls}>
            <Text style={styles.radiusLabel}>
              Radius: <Text style={styles.bold}>{radiusKm.toFixed(1)} km</Text>
            </Text>

            <Slider
              style={styles.slider}
              minimumValue={1}
              maximumValue={10}
              step={0.5}
              value={radiusKm}
              onValueChange={handleSliderChange}
              minimumTrackTintColor="#111827"
              maximumTrackTintColor="#d1d5db"
              thumbTintColor="#111827"
            />

            <View style={styles.scanRow}>
              <Text style={styles.scanHint}>
                {hasScanned
                  ? `${scannedRides.length} ride(s) found — tap pin bubble`
                  : "Press Scan to load rides in circle"}
              </Text>

              <Pressable
                style={[styles.scanButton, scanning && styles.buttonDisabled]}
                disabled={scanning}
                onPress={handleScan}
              >
                <Text style={styles.scanText}>
                  {scanning ? "Scanning..." : "Scan"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    backgroundColor: "#f9fafb",
    overflow: "hidden",
  },
  headerBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  headerText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563eb",
  },
  body: {
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  error: {
    color: "#dc2626",
    fontSize: 12,
    padding: 8,
  },
  map: {
    height: 240,
    width: "100%",
  },
  loadingMap: {
    height: 160,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f4f6",
  },
  loadingText: {
    color: "#6b7280",
    fontSize: 13,
  },
  controls: {
    padding: 12,
    backgroundColor: "#ffffff",
    gap: 4,
  },
  radiusLabel: {
    fontSize: 13,
    color: "#374151",
  },
  bold: {
    fontWeight: "700",
    color: "#111827",
  },
  slider: {
    width: "100%",
    height: 36,
  },
  scanRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  scanHint: {
    flex: 1,
    fontSize: 12,
    color: "#6b7280",
  },
  scanButton: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  scanText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
