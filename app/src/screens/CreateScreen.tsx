import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { ApiFieldError, createRide } from "../api";
import { Coordinates, MapPickerModal } from "../components/MapPickerModal";
import {
  CITY_RADIUS_KM,
  CityInfo,
  DEFAULT_CITY,
  getDistanceKm,
  getFastCurrentPosition,
  reverseGeocodeLocation,
  searchCity,
} from "../location";

type Props = {
  token: string;
  onRideCreated: () => void;
};

type PickerMode = "date" | "from" | "to" | null;
type MapTarget = "pickup" | "drop" | null;

function padTwo(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateDisplay(date: Date): string {
  return `${padTwo(date.getDate())}-${padTwo(date.getMonth() + 1)}-${date.getFullYear()}`;
}

function formatTimeDisplay(date: Date): string {
  return `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
}

function combineDateAndTime(datePart: Date, timePart: Date): Date {
  return new Date(
    datePart.getFullYear(),
    datePart.getMonth(),
    datePart.getDate(),
    timePart.getHours(),
    timePart.getMinutes(),
    0,
    0
  );
}

export function CreateScreen({ token, onRideCreated }: Props) {
  const [city, setCity] = useState<CityInfo>(DEFAULT_CITY);
  const [cityQuery, setCityQuery] = useState("");
  const [cityError, setCityError] = useState("");
  const [searchingCity, setSearchingCity] = useState(false);

  const [pickupCoords, setPickupCoords] = useState<Coordinates | null>(null);
  const [pickupName, setPickupName] = useState("");

  const [dropCoords, setDropCoords] = useState<Coordinates | null>(null);
  const [dropName, setDropName] = useState("");

  const [rideDate, setRideDate] = useState<Date | null>(null);
  const [fromTime, setFromTime] = useState<Date | null>(null);
  const [toTime, setToTime] = useState<Date | null>(null);

  const [vehicle, setVehicle] = useState<"Auto" | "Cab" | null>(null);
  const [seats, setSeats] = useState<number | null>(null);
  const [fareKnown, setFareKnown] = useState(false);
  const [fareRupees, setFareRupees] = useState("");

  const [mapTarget, setMapTarget] = useState<MapTarget>(null);
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);

  const [errorField, setErrorField] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function detectCity() {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;

        const coords = await getFastCurrentPosition();
        if (!coords) return;
        const { latitude, longitude } = coords;
        const info = await reverseGeocodeLocation(latitude, longitude);
        setCity({
          name: info.city || DEFAULT_CITY.name,
          latitude,
          longitude,
        });
      } catch {
        // Keep default city if GPS/network fails
      }
    }

    detectCity();
  }, []);

  function clearOutOfCityPins(newCity: CityInfo) {
    if (
      pickupCoords &&
      getDistanceKm(
        pickupCoords.latitude,
        pickupCoords.longitude,
        newCity.latitude,
        newCity.longitude
      ) > CITY_RADIUS_KM
    ) {
      setPickupCoords(null);
      setPickupName("");
    }
    if (
      dropCoords &&
      getDistanceKm(
        dropCoords.latitude,
        dropCoords.longitude,
        newCity.latitude,
        newCity.longitude
      ) > CITY_RADIUS_KM
    ) {
      setDropCoords(null);
      setDropName("");
    }
  }

  async function handleCitySearch() {
    setCityError("");
    if (!cityQuery.trim()) {
      setCityError("Enter a city name to search.");
      return;
    }

    setSearchingCity(true);
    try {
      const found = await searchCity(cityQuery);
      if (!found) {
        setCityError("City not found. Try another name.");
        return;
      }
      setCity(found);
      clearOutOfCityPins(found);
      setCityQuery("");
    } catch {
      setCityError("Could not search city. Check your connection.");
    } finally {
      setSearchingCity(false);
    }
  }

  const seatOptions = vehicle === "Cab" ? [1, 2, 3] : [1, 2];

  function handleSelectVehicle(choice: "Auto" | "Cab") {
    setVehicle(choice);
    if (choice === "Auto" && seats === 3) {
      setSeats(2);
    }
  }

  function handlePickerChange(event: DateTimePickerEvent, selected?: Date) {
    const current = pickerMode;
    if (Platform.OS === "android") {
      setPickerMode(null);
    }
    if (event.type !== "set" || !selected) return;

    if (current === "date") {
      setRideDate(selected);
    } else if (current === "from") {
      setFromTime(selected);
      if (!toTime) {
        setToTime(selected);
      }
    } else if (current === "to") {
      setToTime(selected);
    }
  }

  function getPickerValue(): Date {
    if (pickerMode === "date") return rideDate ?? new Date();
    if (pickerMode === "from") return fromTime ?? new Date();
    return toTime ?? fromTime ?? new Date();
  }

  function setFieldError(field: string, message: string) {
    setErrorField(field);
    setErrorMessage(message);
  }

  async function handleCreateRide() {
    setErrorField("");
    setErrorMessage("");

    if (!pickupCoords || !pickupName.trim()) {
      setFieldError("pickup", "Tap the map for pickup and enter a short name.");
      return;
    }
    if (!dropCoords || !dropName.trim()) {
      setFieldError("drop", "Tap the map for drop and enter a short name.");
      return;
    }
    if (!rideDate) {
      setFieldError("date", "Please select a date.");
      return;
    }
    if (!fromTime) {
      setFieldError("departFrom", "Please select a 'From' time.");
      return;
    }
    if (!toTime) {
      setFieldError("departTo", "Please select a 'To' time.");
      return;
    }
    if (!vehicle) {
      setFieldError("vehicle", "Please choose Auto or Cab.");
      return;
    }
    if (!seats) {
      setFieldError("seats", "Please select free seats.");
      return;
    }

    let totalFarePaise: number | null = null;
    if (fareKnown) {
      const parsed = Number(fareRupees.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFieldError("fare", "Enter a valid fare amount in ₹.");
        return;
      }
      totalFarePaise = Math.round(parsed * 100);
    }

    const departFrom = combineDateAndTime(rideDate, fromTime);
    const departTo = combineDateAndTime(rideDate, toTime);

    setSubmitting(true);
    try {
      await createRide(token, {
        pickupName: pickupName.trim(),
        pickupLat: pickupCoords.latitude,
        pickupLng: pickupCoords.longitude,
        dropName: dropName.trim(),
        dropLat: dropCoords.latitude,
        dropLng: dropCoords.longitude,
        departFrom: departFrom.toISOString(),
        departTo: departTo.toISOString(),
        vehicle,
        seats,
        totalFare: totalFarePaise,
      });

      // Reset form for the next ride
      setPickupCoords(null);
      setPickupName("");
      setDropCoords(null);
      setDropName("");
      setRideDate(null);
      setFromTime(null);
      setToTime(null);
      setVehicle(null);
      setSeats(null);
      setFareKnown(false);
      setFareRupees("");

      Alert.alert("Ride created");
      onRideCreated();
    } catch (err) {
      if (err instanceof ApiFieldError) {
        setFieldError(err.field || "general", err.message);
      } else {
        setFieldError(
          "general",
          err instanceof Error ? err.message : "Could not create ride."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Create Ride</Text>

      {/* City selector & search */}
      <View style={styles.cityBox}>
        <Text style={styles.cityCurrent}>City: {city.name}</Text>
        <View style={styles.citySearchRow}>
          <TextInput
            style={styles.cityInput}
            placeholder="Search a different city..."
            value={cityQuery}
            onChangeText={setCityQuery}
          />
          <Pressable
            style={styles.citySearchButton}
            onPress={handleCitySearch}
            disabled={searchingCity}
          >
            <Text style={styles.citySearchText}>
              {searchingCity ? "..." : "Search"}
            </Text>
          </Pressable>
        </View>
        {cityError ? <Text style={styles.error}>{cityError}</Text> : null}
      </View>

      {errorField === "general" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* 1. Pickup */}
      <Text style={styles.label}>1. Pickup</Text>
      <Pressable
        style={styles.pickerButton}
        onPress={() => setMapTarget("pickup")}
      >
        <Text style={styles.pickerButtonText}>
          {pickupCoords
            ? `Pin set (${pickupCoords.latitude.toFixed(4)}, ${pickupCoords.longitude.toFixed(4)})`
            : "Tap to pick Pickup on Map"}
        </Text>
      </Pressable>
      <TextInput
        style={styles.input}
        placeholder="Short pickup name (e.g. Metro Gate 2)"
        value={pickupName}
        onChangeText={setPickupName}
      />
      {errorField === "pickup" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* 2. Drop */}
      <Text style={styles.label}>2. Drop</Text>
      <Pressable
        style={styles.pickerButton}
        onPress={() => setMapTarget("drop")}
      >
        <Text style={styles.pickerButtonText}>
          {dropCoords
            ? `Pin set (${dropCoords.latitude.toFixed(4)}, ${dropCoords.longitude.toFixed(4)})`
            : "Tap to pick Drop on Map"}
        </Text>
      </Pressable>
      <TextInput
        style={styles.input}
        placeholder="Short drop name (e.g. Campus Main Gate)"
        value={dropName}
        onChangeText={setDropName}
      />
      {errorField === "drop" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* 3. Date */}
      <Text style={styles.label}>3. Date</Text>
      <Pressable
        style={styles.pickerButton}
        onPress={() => setPickerMode("date")}
      >
        <Text style={styles.pickerButtonText}>
          {rideDate ? formatDateDisplay(rideDate) : "Select Date"}
        </Text>
      </Pressable>
      {errorField === "date" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* 4. Time */}
      <Text style={styles.label}>4. Time (same value = exact time)</Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.pickerButton, styles.half]}
          onPress={() => setPickerMode("from")}
        >
          <Text style={styles.pickerButtonText}>
            {fromTime ? `From: ${formatTimeDisplay(fromTime)}` : "From Time"}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.pickerButton, styles.half]}
          onPress={() => setPickerMode("to")}
        >
          <Text style={styles.pickerButtonText}>
            {toTime ? `To: ${formatTimeDisplay(toTime)}` : "To Time"}
          </Text>
        </Pressable>
      </View>
      {(errorField === "departFrom" || errorField === "departTo") &&
      errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {pickerMode && (
        <View>
          <DateTimePicker
            value={getPickerValue()}
            mode={pickerMode === "date" ? "date" : "time"}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            minimumDate={pickerMode === "date" ? new Date() : undefined}
            maximumDate={
              pickerMode === "date"
                ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
                : undefined
            }
            onChange={handlePickerChange}
          />
          {Platform.OS === "ios" && (
            <Pressable
              style={styles.pickerButton}
              onPress={() => setPickerMode(null)}
            >
              <Text style={styles.pickerButtonText}>Done</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* 5. Vehicle */}
      <Text style={styles.label}>5. Vehicle</Text>
      <View style={styles.row}>
        {(["Auto", "Cab"] as const).map((option) => (
          <Pressable
            key={option}
            style={[
              styles.optionButton,
              vehicle === option && styles.optionButtonSelected,
            ]}
            onPress={() => handleSelectVehicle(option)}
          >
            <Text
              style={[
                styles.optionText,
                vehicle === option && styles.optionTextSelected,
              ]}
            >
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
      {errorField === "vehicle" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* 6. Seats */}
      <Text style={styles.label}>6. Seats free for others</Text>
      <View style={styles.row}>
        {seatOptions.map((count) => (
          <Pressable
            key={count}
            style={[
              styles.optionButton,
              seats === count && styles.optionButtonSelected,
            ]}
            onPress={() => setSeats(count)}
          >
            <Text
              style={[
                styles.optionText,
                seats === count && styles.optionTextSelected,
              ]}
            >
              {count}
            </Text>
          </Pressable>
        ))}
      </View>
      {errorField === "seats" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* Fare (optional) */}
      <Text style={styles.label}>7. Fare (optional)</Text>
      <View style={styles.row}>
        <Pressable
          style={[
            styles.optionButton,
            !fareKnown && styles.optionButtonSelected,
          ]}
          onPress={() => {
            setFareKnown(false);
            setFareRupees("");
          }}
        >
          <Text
            style={[
              styles.optionText,
              !fareKnown && styles.optionTextSelected,
            ]}
          >
            Not sure yet
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.optionButton,
            fareKnown && styles.optionButtonSelected,
          ]}
          onPress={() => setFareKnown(true)}
        >
          <Text
            style={[
              styles.optionText,
              fareKnown && styles.optionTextSelected,
            ]}
          >
            Fixed / Known
          </Text>
        </Pressable>
      </View>

      {fareKnown && (
        <TextInput
          style={styles.input}
          placeholder="Total fare in ₹ (e.g. 150)"
          value={fareRupees}
          onChangeText={setFareRupees}
          keyboardType="decimal-pad"
        />
      )}
      {errorField === "fare" && errorMessage ? (
        <Text style={styles.error}>{errorMessage}</Text>
      ) : null}

      {/* 8. Create ride button */}
      <Pressable
        style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
        onPress={handleCreateRide}
        disabled={submitting}
      >
        <Text style={styles.submitText}>
          {submitting ? "Creating ride..." : "Create ride"}
        </Text>
      </Pressable>

      <MapPickerModal
        visible={mapTarget !== null}
        title={mapTarget === "pickup" ? "Pick Pickup Location" : "Pick Drop Location"}
        city={city}
        initialCoords={mapTarget === "pickup" ? pickupCoords : dropCoords}
        onCancel={() => setMapTarget(null)}
        onConfirm={(coords, suggestedName) => {
          const validName =
            suggestedName &&
            suggestedName !== "Selected location" &&
            suggestedName !== "Finding place name...";

          if (mapTarget === "pickup") {
            setPickupCoords(coords);
            if (validName) {
              setPickupName(suggestedName);
            }
          } else if (mapTarget === "drop") {
            setDropCoords(coords);
            if (validName) {
              setDropName(suggestedName);
            }
          }
          setMapTarget(null);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  container: {
    padding: 20,
    paddingTop: 52,
    paddingBottom: 110,
    gap: 10,
  },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 4,
  },
  cityBox: {
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  cityCurrent: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  citySearchRow: {
    flexDirection: "row",
    gap: 8,
  },
  cityInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: "#ffffff",
  },
  citySearchButton: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  citySearchText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
    marginTop: 6,
  },
  pickerButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#f9fafb",
  },
  pickerButtonText: {
    fontSize: 15,
    color: "#111827",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  half: {
    flex: 1,
  },
  optionButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  optionButtonSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  optionText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#111827",
  },
  optionTextSelected: {
    color: "#ffffff",
    fontWeight: "600",
  },
  error: {
    color: "#dc2626",
    fontSize: 13,
  },
  submitButton: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 14,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
