import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Text } from "react-native-paper";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  getErrorMessage,
  imageUrl,
  Workshop,
  workshopsApi,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

// ------------------------------------------------------------------
// Small helpers and constants (kept outside the component because they
// don't depend on anything that changes while the screen is open)
// ------------------------------------------------------------------

// Stand-in for the phone's GPS: every distance is measured from the centre of Kielce.
// Later you can replace this with the real position using the `expo-location` package.
const USER_LOCATION = { latitude: 50.8661, longitude: 20.6286 };

// The design shows a coloured square for each workshop. We pick one by the workshop id,
// so a workshop always keeps the same colour.
const TILE_COLORS = ["#1F4E5F", "#3A3A40", "#2F6A80", "#5A4636"];

// The server sends latitude/longitude but not a distance, so we work it out ourselves.
// This is the "haversine" formula: straight-line distance between two points on a sphere.
function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a)); // 6371 = Earth's radius in km
}

// A Workshop from the API, plus the distance we calculated.
// null = the workshop has no coordinates saved.
type WorkshopWithDistance = Workshop & { distanceKm: number | null };

// ------------------------------------------------------------------
// The screen
// ------------------------------------------------------------------
export default function HomeScreen() {
  const { user, logout } = useAuth();

  // useNavigation gives us the `navigate` function. We type it with RootStackParamList
  // (from App.tsx) so TypeScript checks the screen name and its params for us.
  // WorkshopDetails lives in the root stack, one level above these tabs; navigate()
  // automatically looks upwards until it finds a screen with that name.
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // State = values that, when changed, make React redraw the screen.
  const [workshops, setWorkshops] = useState<WorkshopWithDistance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  // Ask the server for the workshops (GET /workshops via workshopsApi in client.ts).
  async function loadWorkshops() {
    setLoading(true);
    setError("");
    try {
      const data = await workshopsApi.getAll();

      // Add a distance to each workshop...
      const withDistance = data.map((w) => ({
        ...w,
        distanceKm:
          w.latitude !== null && w.longitude !== null
            ? distanceKm(
                USER_LOCATION.latitude,
                USER_LOCATION.longitude,
                w.latitude,
                w.longitude,
              )
            : null,
      }));

      // ...and sort so the closest is first (workshops without coordinates go last).
      withDistance.sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
      );

      setWorkshops(withDistance);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  // useEffect with [] runs once, when the screen first appears: that's our "on load".
  useEffect(() => {
    loadWorkshops();
  }, []);

  // Search: keep a workshop if the typed text appears in its name or address.
  const query = search.trim().toLowerCase();
  const visibleWorkshops = workshops.filter((w) =>
    `${w.name} ${w.address ?? ""}`.toLowerCase().includes(query),
  );

  // "Mohab Ramadan" -> first name "Mohab", initials "MR"
  const nameParts = (user?.full_name ?? "").split(" ").filter(Boolean);
  const firstName = nameParts[0] ?? "";
  const initials = nameParts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  // Below the header we show a spinner, an error, or the list, depending on the state.
  function renderBody() {
    if (loading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <Button
            mode="outlined"
            onPress={loadWorkshops}
            textColor={colors.secondary}
          >
            Try again
          </Button>
        </View>
      );
    }

    return (
      // FlatList only draws the rows that are on screen, so it stays fast with long lists.
      <FlatList
        data={visibleWorkshops}
        keyExtractor={(w) => String(w.id)} // a unique key per row
        renderItem={({ item }) => (
          <WorkshopCard
            workshop={item}
            onPress={() =>
              navigation.navigate("WorkshopDetails", {
                workshopId: item.id,
                name: item.name,
              })
            }
          />
        )}
        ListHeaderComponent={
          <Text style={styles.sectionTitle}>Nearby workshops</Text>
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>No workshops found.</Text>
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled" // lets you tap a card while the keyboard is open
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* ---------- Fixed header (does not scroll) ---------- */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View style={styles.greetingBox}>
            <Text style={styles.greeting}>Hi, {firstName}</Text>
            <Text style={styles.title}>Where to, pit crew?</Text>
          </View>

          <Pressable
            style={styles.avatar}
            onPress={() => navigation.navigate("Profile")}
            accessibilityRole="button"
            accessibilityLabel="Your profile"
          >
            {user?.avatar_url ? (
              <Image
                source={{ uri: imageUrl(user.avatar_url)! }}
                style={styles.avatarImage}
              />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </Pressable>
        </View>

        {/* Location chip. The text is fixed for now (see USER_LOCATION above). */}
        <View style={styles.chip}>
          <Ionicons
            name="location-outline"
            size={14}
            color={colors.secondary}
          />
          <Text style={styles.chipText}>Near you · Kielce</Text>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search workshops or services"
            placeholderTextColor={colors.muted}
            value={search}
            onChangeText={setSearch} // runs on every keystroke, so the list filters live
            autoCorrect={false}
          />
        </View>
      </View>

      <View style={styles.divider} />

      {renderBody()}
    </SafeAreaView>
  );
}

// ------------------------------------------------------------------
// One row of the list. Its own component so the code above stays readable
// and you can reuse it on other screens.
// ------------------------------------------------------------------
function WorkshopCard({
  workshop,
  onPress,
}: {
  workshop: WorkshopWithDistance;
  onPress: () => void;
}) {
  return (
    <Pressable
      // Pressable passes `pressed`, so the card can fade slightly while a finger is on it.
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={onPress}
    >
      <View
        style={[
          styles.tile,
          { backgroundColor: TILE_COLORS[workshop.id % TILE_COLORS.length] },
        ]}
      >
        <MaterialCommunityIcons name="garage" size={44} color="#FFFFFF" />
      </View>

      <View style={styles.cardBody}>
        <View>
          <Text style={styles.cardName} numberOfLines={1}>
            {workshop.name}
          </Text>
          <Text style={styles.cardAddress} numberOfLines={1}>
            {workshop.address}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Ionicons name="star" size={14} color={colors.primary} />
          {/* A rating of 0 means "no reviews yet", so we show "New" instead of 0.0 */}
          <Text style={styles.rating}>
            {workshop.avg_rating > 0 ? workshop.avg_rating.toFixed(1) : "New"}
          </Text>
          {workshop.distanceKm !== null && (
            <>
              <Text style={styles.dot}>•</Text>
              <Text style={styles.distance}>
                {workshop.distanceKm.toFixed(1)} km
              </Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },

  // header
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 12 },
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  greetingBox: { flex: 1 }, // flex: 1 = take all the space the avatar doesn't need
  greeting: { fontSize: 15, color: colors.muted },
  title: { fontSize: 26, fontWeight: "800", color: colors.text },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start", // shrink to the text instead of stretching full width
    backgroundColor: colors.secondarySoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.secondary },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: 20 },

  // list
  list: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
    marginTop: 24,
    marginBottom: 6,
  },
  emptyText: { textAlign: "center", color: colors.muted, marginTop: 24 },

  // card
  card: {
    flexDirection: "row",
    gap: 14,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardPressed: { opacity: 0.7 },
  tile: {
    width: 88,
    height: 88,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: { flex: 1, justifyContent: "space-between", paddingVertical: 2 },
  cardName: { fontSize: 18, fontWeight: "800", color: colors.text },
  cardAddress: { fontSize: 14, color: colors.muted, marginTop: 2 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rating: { fontSize: 15, fontWeight: "800", color: colors.text },
  dot: { fontSize: 15, color: colors.border },
  distance: { fontSize: 15, color: colors.muted },

  // loading / error
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  errorText: { textAlign: "center", color: colors.muted, fontSize: 15 },
  avatarImage: { width: 44, height: 44, borderRadius: 22 },
});
