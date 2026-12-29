import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";
import {
  cancelRide,
  CreatedRideWithRequests,
  fetchFindRides,
  fetchMyRides,
  formatPaise,
  MyRequestedRide,
  PublicRide,
  RadiusSearchParams,
  withdrawJoinRequest,
} from "../api";
import { ChatModal } from "../components/ChatModal";
import { CreatorRideModal } from "../components/CreatorRideModal";
import { Coordinates, MapPickerModal } from "../components/MapPickerModal";
import { NearbyRidesMap } from "../components/NearbyRidesMap";
import { RideDetailModal } from "../components/RideDetailModal";
import {
  CityInfo,
  DEFAULT_CITY,
  getFastCurrentPosition,
  reverseGeocodeLocation,
} from "../location";

const RADIUS_OPTIONS = [1, 2, 5, 10];

type Props = {
  token: string;
  currentUserId: string;
  refreshKey: number;
};

type Section = "find" | "mine";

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
    ? `${dateStr} • ${fromTime}`
    : `${dateStr} • ${fromTime} - ${toTime}`;
}

export function RidesScreen({ token, currentUserId, refreshKey }: Props) {
  const [section, setSection] = useState<Section>("find");
  const [findRides, setFindRides] = useState<PublicRide[]>([]);
  const [createdRides, setCreatedRides] = useState<CreatedRideWithRequests[]>(
    []
  );
  const [requestedRides, setRequestedRides] = useState<MyRequestedRide[]>([]);
  const [selectedRide, setSelectedRide] = useState<PublicRide | null>(null);
  const [selectedCreatedRide, setSelectedCreatedRide] =
    useState<CreatedRideWithRequests | null>(null);
  const [chatJoinRequestId, setChatJoinRequestId] = useState<string | null>(
    null
  );
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Radius search state
  const [city, setCity] = useState<CityInfo>(DEFAULT_CITY);
  const [showRadiusFilter, setShowRadiusFilter] = useState(false);
  const [searchPickup, setSearchPickup] = useState<Coordinates | null>(null);
  const [searchPickupName, setSearchPickupName] = useState("");
  const [searchDrop, setSearchDrop] = useState<Coordinates | null>(null);
  const [searchDropName, setSearchDropName] = useState("");
  const [radiusKm, setRadiusKm] = useState(5);
  const [activeSearch, setActiveSearch] = useState<RadiusSearchParams | null>(
    null
  );
  const [mapTarget, setMapTarget] = useState<"pickup" | "drop" | null>(null);

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then(async (perm) => {
        if (perm.status !== "granted") return;
        const coords = await getFastCurrentPosition();
        if (!coords) return;
        const info = await reverseGeocodeLocation(
          coords.latitude,
          coords.longitude
        );
        setCity({
          name: info.city || DEFAULT_CITY.name,
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
      })
      .catch(() => {
        // Keep default city
      });
  }, []);

  const loadData = useCallback(async () => {
    setError("");
    setRefreshing(true);
    try {
      const [findRes, mineRes] = await Promise.all([
        fetchFindRides(token, activeSearch),
        fetchMyRides(token),
      ]);
      setFindRides(findRes.rides);
      setCreatedRides(mineRes.createdRides);
      setRequestedRides(mineRes.requestedRides);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load rides.");
    } finally {
      setRefreshing(false);
    }
  }, [token, activeSearch]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  async function handleCancelRide(rideId: string) {
    setBusyId(rideId);
    try {
      await cancelRide(token, rideId);
      await loadData();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not cancel ride."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleWithdraw(requestId: string) {
    setBusyId(requestId);
    try {
      await withdrawJoinRequest(token, requestId);
      await loadData();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not update request."
      );
    } finally {
      setBusyId(null);
    }
  }

  function openChatAfterModalClose(joinRequestId: string) {
    setSelectedRide(null);
    setSelectedCreatedRide(null);
    setTimeout(() => {
      setChatJoinRequestId(joinRequestId);
    }, 200);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Rides</Text>

      <View style={styles.toggleRow}>
        <Pressable
          style={[
            styles.toggleButton,
            section === "find" && styles.toggleButtonActive,
          ]}
          onPress={() => setSection("find")}
        >
          <Text
            style={[
              styles.toggleText,
              section === "find" && styles.toggleTextActive,
            ]}
          >
            Find rides
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.toggleButton,
            section === "mine" && styles.toggleButtonActive,
          ]}
          onPress={() => setSection("mine")}
        >
          <Text
            style={[
              styles.toggleText,
              section === "mine" && styles.toggleTextActive,
            ]}
          >
            My rides
          </Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {section === "find" && (
        <NearbyRidesMap
          token={token}
          onSelectRide={(ride) => setSelectedRide(ride)}
        />
      )}

      {section === "find" && (
        <View style={styles.filterContainer}>
          <Pressable
            style={styles.filterHeaderBtn}
            onPress={() => setShowRadiusFilter((prev) => !prev)}
          >
            <Text style={styles.filterHeaderText}>
              {activeSearch
                ? `Radius filter: ${activeSearch.radiusKm} km (active)`
                : "Search by radius"}
            </Text>
            <Text style={styles.filterToggleIcon}>
              {showRadiusFilter ? "▲" : "▼"}
            </Text>
          </Pressable>

          {showRadiusFilter && (
            <View style={styles.filterBody}>
              <Pressable
                style={styles.filterPickBtn}
                onPress={() => setMapTarget("pickup")}
              >
                <Text style={styles.filterPickText}>
                  {searchPickup
                    ? `Pickup: ${searchPickupName || "Pin set"}`
                    : "Pick Pickup on Map"}
                </Text>
              </Pressable>

              <Pressable
                style={styles.filterPickBtn}
                onPress={() => setMapTarget("drop")}
              >
                <Text style={styles.filterPickText}>
                  {searchDrop
                    ? `Drop: ${searchDropName || "Pin set"}`
                    : "Pick Drop on Map"}
                </Text>
              </Pressable>

              <View style={styles.radiusRow}>
                {RADIUS_OPTIONS.map((km) => (
                  <Pressable
                    key={km}
                    style={[
                      styles.radiusChip,
                      radiusKm === km && styles.radiusChipSelected,
                    ]}
                    onPress={() => setRadiusKm(km)}
                  >
                    <Text
                      style={[
                        styles.radiusText,
                        radiusKm === km && styles.radiusTextSelected,
                      ]}
                    >
                      {km} km
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.filterActions}>
                <Pressable
                  style={styles.clearFilterBtn}
                  onPress={() => {
                    setSearchPickup(null);
                    setSearchPickupName("");
                    setSearchDrop(null);
                    setSearchDropName("");
                    setActiveSearch(null);
                    setShowRadiusFilter(false);
                  }}
                >
                  <Text style={styles.clearFilterText}>Clear</Text>
                </Pressable>

                <Pressable
                  style={styles.applyFilterBtn}
                  onPress={() => {
                    if (!searchPickup || !searchDrop) {
                      Alert.alert(
                        "Pick both locations",
                        "Choose both Pickup and Drop on the map first."
                      );
                      return;
                    }
                    setActiveSearch({
                      pickupLat: searchPickup.latitude,
                      pickupLng: searchPickup.longitude,
                      dropLat: searchDrop.latitude,
                      dropLng: searchDrop.longitude,
                      radiusKm,
                    });
                    setShowRadiusFilter(false);
                  }}
                >
                  <Text style={styles.applyFilterText}>Apply</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}

      {section === "find" ? (
        <FlatList
          data={findRides}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={loadData} />
          }
          ListEmptyComponent={
            !refreshing ? (
              <Text style={styles.emptyText}>No rides yet. Create one.</Text>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => setSelectedRide(item)}
            >
              <Text style={styles.routeText}>
                {item.pickupName} → {item.dropName}
              </Text>
              <Text style={styles.metaText}>
                {formatDateTimeRange(item.departFrom, item.departTo)}
              </Text>
              <Text style={styles.metaText}>
                {item.vehicle} • {item.seats} seat(s) left • By{" "}
                {item.creator.firstName}
              </Text>
              <Text style={styles.metaText}>
                {item.fareSplit
                  ? `Fare: ${formatPaise(item.fareSplit.totalFare)} • Share: ${formatPaise(item.fareSplit.riderSharePaise)}`
                  : "Fare: Not specified"}
              </Text>
            </Pressable>
          )}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={loadData} />
          }
        >
          <Text style={styles.sectionTitle}>Rides I created</Text>
          {createdRides.length === 0 ? (
            <Text style={styles.emptySubText}>
              You haven&apos;t created any rides yet.
            </Text>
          ) : (
            createdRides.map((ride) => (
              <Pressable
                key={ride.id}
                style={styles.card}
                onPress={() => setSelectedCreatedRide(ride)}
              >
                <Text style={styles.routeText}>
                  {ride.pickupName} → {ride.dropName}
                </Text>
                <Text style={styles.metaText}>
                  {formatDateTimeRange(ride.departFrom, ride.departTo)}
                </Text>
                <Text style={styles.metaText}>
                  {ride.vehicle} • {ride.seats} seat(s) • Status:{" "}
                  <Text style={styles.statusBold}>{ride.status}</Text>
                </Text>
                <Text style={styles.metaText}>
                  {ride.fareSplit
                    ? `Fare: ${formatPaise(ride.fareSplit.totalFare)} • Your share: ${formatPaise(ride.fareSplit.creatorSharePaise)}`
                    : "Fare: Not specified"}
                </Text>
                <Text style={styles.pendingText}>
                  {ride.pendingCount} pending request(s) — tap to view
                </Text>

                {ride.status === "open" && (
                  <Pressable
                    style={[
                      styles.cancelButton,
                      busyId === ride.id && styles.buttonDisabled,
                    ]}
                    disabled={busyId === ride.id}
                    onPress={() => handleCancelRide(ride.id)}
                  >
                    <Text style={styles.cancelText}>
                      {busyId === ride.id ? "Cancelling..." : "Cancel"}
                    </Text>
                  </Pressable>
                )}
              </Pressable>
            ))
          )}

          <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
            Rides I asked about or requested
          </Text>
          {requestedRides.length === 0 ? (
            <Text style={styles.emptySubText}>No requests yet.</Text>
          ) : (
            requestedRides.map((reqItem) => (
              <Pressable
                key={reqItem.id}
                style={styles.card}
                onPress={() => setChatJoinRequestId(reqItem.id)}
              >
                <Text style={styles.routeText}>
                  {reqItem.ride.pickupName} → {reqItem.ride.dropName}
                </Text>
                <Text style={styles.metaText}>
                  {formatDateTimeRange(
                    reqItem.ride.departFrom,
                    reqItem.ride.departTo
                  )}
                </Text>
                <Text style={styles.metaText}>
                  By {reqItem.ride.creator.firstName} • Request status:{" "}
                  <Text style={styles.statusBold}>{reqItem.status}</Text>
                </Text>
                <Text style={styles.metaText}>
                  {reqItem.ride.fareSplit
                    ? `Fare: ${formatPaise(reqItem.ride.fareSplit.totalFare)} • Rider share: ${formatPaise(reqItem.ride.fareSplit.riderSharePaise)}`
                    : "Fare: Not specified"}
                </Text>

                <View style={styles.reqActions}>
                  <Pressable
                    style={styles.chatSmallButton}
                    onPress={() => setChatJoinRequestId(reqItem.id)}
                  >
                    <Text style={styles.chatSmallText}>Open chat</Text>
                  </Pressable>

                  {(reqItem.status === "pending" ||
                    reqItem.status === "accepted") && (
                    <Pressable
                      style={[
                        styles.cancelButton,
                        busyId === reqItem.id && styles.buttonDisabled,
                      ]}
                      disabled={busyId === reqItem.id}
                      onPress={() => handleWithdraw(reqItem.id)}
                    >
                      <Text style={styles.cancelText}>
                        {busyId === reqItem.id
                          ? "Updating..."
                          : reqItem.status === "pending"
                          ? "Withdraw"
                          : "Leave"}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}

      <RideDetailModal
        token={token}
        ride={selectedRide}
        onClose={() => setSelectedRide(null)}
        onRequestSent={loadData}
        onOpenChat={openChatAfterModalClose}
      />

      <CreatorRideModal
        token={token}
        ride={selectedCreatedRide}
        onClose={() => setSelectedCreatedRide(null)}
        onUpdated={loadData}
        onOpenChat={openChatAfterModalClose}
      />

      <ChatModal
        token={token}
        currentUserId={currentUserId}
        joinRequestId={chatJoinRequestId}
        onClose={() => setChatJoinRequestId(null)}
        onUpdated={loadData}
      />

      <MapPickerModal
        visible={mapTarget !== null}
        title={
          mapTarget === "pickup"
            ? "Pick Search Pickup"
            : "Pick Search Drop"
        }
        city={city}
        initialCoords={mapTarget === "pickup" ? searchPickup : searchDrop}
        onCancel={() => setMapTarget(null)}
        onConfirm={(coords, suggestedName) => {
          if (mapTarget === "pickup") {
            setSearchPickup(coords);
            setSearchPickupName(suggestedName);
          } else if (mapTarget === "drop") {
            setSearchDrop(coords);
            setSearchDropName(suggestedName);
          }
          setMapTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
    paddingTop: 52,
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  toggleButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  toggleButtonActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  toggleText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
  },
  toggleTextActive: {
    color: "#ffffff",
  },
  error: {
    color: "#dc2626",
    marginBottom: 10,
  },
  listContent: {
    paddingBottom: 110,
    gap: 10,
  },
  emptyText: {
    textAlign: "center",
    color: "#6b7280",
    fontSize: 16,
    marginTop: 40,
  },
  emptySubText: {
    color: "#6b7280",
    fontSize: 14,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 6,
  },
  card: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 14,
    backgroundColor: "#f9fafb",
    gap: 4,
  },
  routeText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  metaText: {
    fontSize: 14,
    color: "#4b5563",
  },
  statusBold: {
    fontWeight: "700",
    color: "#111827",
  },
  pendingText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#2563eb",
    marginTop: 2,
  },
  cancelButton: {
    marginTop: 8,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#dc2626",
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  cancelText: {
    color: "#dc2626",
    fontSize: 13,
    fontWeight: "600",
  },
  reqActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  chatSmallButton: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#111827",
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  chatSmallText: {
    color: "#111827",
    fontSize: 13,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  filterContainer: {
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    backgroundColor: "#f9fafb",
  },
  filterHeaderBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  filterHeaderText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  filterToggleIcon: {
    fontSize: 12,
    color: "#6b7280",
  },
  filterBody: {
    padding: 12,
    paddingTop: 4,
    gap: 8,
  },
  filterPickBtn: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 10,
    backgroundColor: "#ffffff",
  },
  filterPickText: {
    fontSize: 14,
    color: "#111827",
  },
  radiusRow: {
    flexDirection: "row",
    gap: 6,
  },
  radiusChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  radiusChipSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  radiusText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
  },
  radiusTextSelected: {
    color: "#ffffff",
  },
  filterActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  clearFilterBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  clearFilterText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "600",
  },
  applyFilterBtn: {
    flex: 2,
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  applyFilterText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
});
