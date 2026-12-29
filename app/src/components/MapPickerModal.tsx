import { useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import MapView, { PoiClickEvent, Region } from "react-native-maps";
import {
  CITY_RADIUS_KM,
  CityInfo,
  getDistanceKm,
  getFastCurrentPosition,
  PlaceSuggestion,
  reverseGeocodeLocation,
  searchPlaceSuggestions,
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
  const [hasPermission, setHasPermission] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const mapRef = useRef<MapView | null>(null);
  const requestIdRef = useRef(0);
  const skipNextLookupRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    const nextStart = initialCoords ?? {
      latitude: city.latitude,
      longitude: city.longitude,
    };
    setCenter(nextStart);
    setError("");
    setSearchQuery("");
    setSuggestions([]);
    lookupPlaceName(nextStart.latitude, nextStart.longitude);

    Location.getForegroundPermissionsAsync()
      .then((perm) => setHasPermission(perm.status === "granted"))
      .catch(() => setHasPermission(false));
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
    if (skipNextLookupRef.current) {
      skipNextLookupRef.current = false;
      return;
    }
    lookupPlaceName(next.latitude, next.longitude);
  }

  function handlePoiClick(event: PoiClickEvent) {
    setError("");
    const { coordinate, name } = event.nativeEvent;
    const cleanName = name.replace(/\s+/g, " ").trim();
    if (!cleanName) return;

    requestIdRef.current++;
    skipNextLookupRef.current = true;
    setCenter(coordinate);
    setPlaceName(cleanName);

    mapRef.current?.animateToRegion(
      {
        latitude: coordinate.latitude,
        longitude: coordinate.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      },
      300
    );
  }

  async function handleMyLocation() {
    setError("");
    setLocating(true);
    try {
      let granted = hasPermission;
      if (!granted) {
        const perm = await Location.requestForegroundPermissionsAsync();
        granted = perm.status === "granted";
        setHasPermission(granted);
      }

      if (!granted) {
        setError(
          "Location permission denied. Drag the map to pick a spot."
        );
        return;
      }

      const next = await getFastCurrentPosition((fresh) => {
        setCenter(fresh);
        mapRef.current?.animateToRegion(
          {
            latitude: fresh.latitude,
            longitude: fresh.longitude,
            latitudeDelta: 0.015,
            longitudeDelta: 0.015,
          },
          300
        );
      });
      if (!next) {
        setError("Could not get your current location.");
        return;
      }
      mapRef.current?.animateToRegion(
        {
          latitude: next.latitude,
          longitude: next.longitude,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        },
        400
      );
      setCenter(next);
      lookupPlaceName(next.latitude, next.longitude);
    } catch {
      setError("Could not get your current location.");
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    if (!visible) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const list = await searchPlaceSuggestions(trimmed, city);
        if (!cancelled) {
          setSuggestions(list);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, visible, city]);

  function selectSuggestion(item: PlaceSuggestion) {
    setError("");
    setSuggestions([]);
    setSearchQuery(item.name);
    requestIdRef.current++;
    skipNextLookupRef.current = true;

    const next = { latitude: item.latitude, longitude: item.longitude };
    setCenter(next);
    setPlaceName(item.name);

    mapRef.current?.animateToRegion(
      {
        latitude: next.latitude,
        longitude: next.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      },
      400
    );
  }

  async function handleAddressSearch() {
    setError("");
    const query = searchQuery.trim();
    if (!query) {
      setError("Type an address or place name to search.");
      return;
    }

    if (suggestions.length > 0) {
      selectSuggestion(suggestions[0]);
      return;
    }

    setSearching(true);
    try {
      const list = await searchPlaceSuggestions(query, city);
      if (list.length > 0) {
        selectSuggestion(list[0]);
        return;
      }

      let results = await Location.geocodeAsync(query);
      if (results.length === 0) {
        results = await Location.geocodeAsync(`${query}, ${city.name}`);
      }

      if (results.length === 0) {
        setError("Address not found. Try a more specific place.");
        return;
      }

      const next = {
        latitude: results[0].latitude,
        longitude: results[0].longitude,
      };
      setSuggestions([]);
      mapRef.current?.animateToRegion(
        {
          latitude: next.latitude,
          longitude: next.longitude,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        },
        400
      );
      setCenter(next);
      lookupPlaceName(next.latitude, next.longitude);
    } catch {
      setError("Could not search address. Please try again.");
    } finally {
      setSearching(false);
    }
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

          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search address or landmark..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              onSubmitEditing={handleAddressSearch}
            />
            <Pressable
              style={[styles.searchButton, searching && styles.buttonDisabled]}
              disabled={searching}
              onPress={handleAddressSearch}
            >
              <Text style={styles.searchButtonText}>
                {searching ? "..." : "Search"}
              </Text>
            </Pressable>
          </View>

          {suggestions.length > 0 && (
            <View style={styles.suggestionsBox}>
              {suggestions.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.suggestionItem}
                  onPress={() => selectSuggestion(item)}
                >
                  <Text style={styles.suggestionName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {item.subtitle ? (
                    <Text style={styles.suggestionSub} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={styles.mapWrapper}>
          <MapView
            ref={mapRef}
            style={styles.map}
            showsUserLocation={hasPermission}
            showsMyLocationButton={false}
            initialRegion={{
              latitude: startCoords.latitude,
              longitude: startCoords.longitude,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
            onRegionChangeComplete={handleRegionChangeComplete}
            onPoiClick={handlePoiClick}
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

          <Pressable
            style={styles.myLocationButton}
            onPress={handleMyLocation}
            disabled={locating}
          >
            <Text style={styles.myLocationText}>
              {locating ? "Locating..." : "My Location"}
            </Text>
          </Pressable>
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
  searchRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: "#f9fafb",
  },
  searchButton: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  searchButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  suggestionsBox: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#ffffff",
    maxHeight: 200,
    overflow: "hidden",
  },
  suggestionItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  suggestionName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  suggestionSub: {
    fontSize: 12,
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
  myLocationButton: {
    position: "absolute",
    right: 16,
    bottom: 16,
    backgroundColor: "#ffffff",
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#d1d5db",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  myLocationText: {
    color: "#111827",
    fontSize: 13,
    fontWeight: "600",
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
