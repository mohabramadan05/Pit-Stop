import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  Appointment,
  AppointmentStatus,
  appointmentsApi,
  getErrorMessage,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

// ------------------------------------------------------------------
// Helpers (outside the component: they don't depend on its state)
// ------------------------------------------------------------------

// Status chip colours from the design: [background, text, dot]
const STATUS_STYLE: Record<
  AppointmentStatus,
  { bg: string; fg: string; dot: string; label: string }
> = {
  pending: { bg: "#FEF3C7", fg: "#92400E", dot: "#D97706", label: "Pending" },
  confirmed: {
    bg: "#DBEAFE",
    fg: "#1D4ED8",
    dot: "#2563EB",
    label: "Confirmed",
  },
  completed: {
    bg: "#DCFCE7",
    fg: "#15803D",
    dot: "#16A34A",
    label: "Completed",
  },
  cancelled: {
    bg: "#F3F4F6",
    fg: "#4B5563",
    dot: "#9CA3AF",
    label: "Cancelled",
  },
};

// Coloured placeholder tiles for requests without an issue photo (from the design)
const TILE_COLORS = [
  { bg: "#2B2B2E", fg: "#FFB08C" },
  { bg: "#DDE9EC", fg: "#1F4E5F" },
  { bg: "#FFE4D6", fg: "#C2410C" },
];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// "Today · 13:30", "Tomorrow · 8:00" or "Mon 9 Nov · 10:30"
function formatWhen(iso: string): string {
  const d = new Date(iso);
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

  if (sameDay(d, today)) return `Today · ${time}`;
  if (sameDay(d, tomorrow)) return `Tomorrow · ${time}`;
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} · ${time}`;
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------
export default function RequestsScreen() {
  const { user, logout } = useAuth();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Requests">>();
  const [requests, setRequests] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true); // first load
  const [refreshing, setRefreshing] = useState(false); // pull-to-refresh
  const [loadError, setLoadError] = useState(""); // shown instead of the list
  const [busyId, setBusyId] = useState<number | null>(null); // request whose button is working
  const [message, setMessage] = useState(""); // snackbar

  // TODO: navigate to the Workshop profile screen once it exists
  const openProfile = () => navigation.navigate("WorkshopProfile");
  // TODO: navigate to the Request details screen once it exists
  const openDetails = (request: Appointment) =>
    navigation.navigate("RequestDetails", { request });

  // GET /appointments?workshopId=...
  const loadRequests = useCallback(async () => {
    if (!user?.workshop_id) return;
    try {
      const data = await appointmentsApi.getForWorkshop(user.workshop_id);
      setRequests(
        data.filter((a) =>
          a.status === "pending" ? true : a.status === "confirmed",
        ),
      );
      setLoadError("");
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.workshop_id]);

  // Reload every time the screen comes into view (e.g. after going back from details)
  useFocusEffect(
    useCallback(() => {
      loadRequests();
    }, [loadRequests]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadRequests();
  };

  // PUT /appointments/:id/status
  const changeStatus = async (
    id: number,
    status: "confirmed" | "cancelled" | "completed",
  ) => {
    setBusyId(id);
    try {
      const updated = await appointmentsApi.setStatus(id, status);
      // Replace just that one request in the list
      setRequests((list) =>
        list.map((r) => (r.id === id ? { ...r, ...updated } : r)),
      );
      const done = {
        confirmed: "Request accepted",
        cancelled: "Request declined",
        completed: "Marked as completed",
      };
      setMessage(done[status]);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  // ---------- One request card ----------
  const renderRequest = ({ item }: { item: Appointment }) => {
    const status = STATUS_STYLE[item.status];
    const tile = TILE_COLORS[item.id % TILE_COLORS.length];
    const busy = busyId === item.id;

    return (
      <View style={styles.card}>
        {/* Top part: opens the details */}

        <Pressable
          onPress={() => openDetails(item)}
          style={({ pressed }) => [styles.cardTop, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${item.service_name}, ${status.label}, ${formatWhen(item.scheduled_at)}`}
        >
          {item.issue_photo_url ? (
            <Image
              source={{ uri: item.issue_photo_url }}
              style={styles.thumb}
            />
          ) : (
            <View
              style={[
                styles.thumb,
                styles.thumbEmpty,
                { backgroundColor: tile.bg },
              ]}
            >
              <MaterialCommunityIcons
                name="image-outline"
                size={30}
                color={tile.fg}
              />
            </View>
          )}

          <View style={styles.cardInfo}>
            <View style={styles.titleRow}>
              <Text style={styles.service} numberOfLines={2}>
                {item.service_name}
              </Text>
              <View style={[styles.chip, { backgroundColor: status.bg }]}>
                <View
                  style={[styles.chipDot, { backgroundColor: status.dot }]}
                />
                <Text style={[styles.chipText, { color: status.fg }]}>
                  {status.label}
                </Text>
              </View>
            </View>
            <Text style={styles.car} numberOfLines={1}>
              {item.make} {item.model} ·{" "}
              <Text style={styles.plate}>{item.plate_number}</Text>
            </Text>
            <View style={styles.whenRow}>
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={15}
                color={colors.secondary}
              />
              <Text style={styles.when}>{formatWhen(item.scheduled_at)}</Text>
            </View>
          </View>

          <MaterialCommunityIcons
            name="chevron-right"
            size={20}
            color={colors.muted}
          />
        </Pressable>

        {/* Dashed "lane line" divider (a dashed box clipped to its top edge works on Android too) */}
        <View style={styles.dividerClip}>
          <View style={styles.dividerDashes} />
        </View>

        {/* Actions depend on the status */}
        {item.status === "pending" && (
          <View style={styles.actions}>
            <Button
              mode="outlined"
              onPress={() => changeStatus(item.id, "cancelled")}
              disabled={busy}
              textColor={colors.text}
              style={[styles.actionButton, styles.declineButton]}
              contentStyle={styles.actionContent}
              labelStyle={styles.actionLabel}
            >
              Decline
            </Button>
            <Button
              mode="contained"
              onPress={() => changeStatus(item.id, "confirmed")}
              loading={busy}
              disabled={busy}
              buttonColor={colors.primary}
              textColor={colors.text}
              style={styles.actionButton}
              contentStyle={styles.actionContent}
              labelStyle={styles.actionLabel}
            >
              Accept
            </Button>
          </View>
        )}

        {item.status === "confirmed" && (
          <Button
            mode="outlined"
            icon="check"
            onPress={() => changeStatus(item.id, "completed")}
            loading={busy}
            disabled={busy}
            textColor={colors.secondary}
            style={styles.completeButton}
            contentStyle={styles.actionContent}
            labelStyle={styles.actionLabel}
          >
            Mark completed
          </Button>
        )}

        {item.status === "completed" && (
          <Text style={styles.closedNote}>
            Marked completed · owner can now leave a review
          </Text>
        )}
        {item.status === "cancelled" && (
          <Text style={styles.closedNote}>
            Declined · the owner has been notified
          </Text>
        )}
      </View>
    );
  };

  // ---------- Empty state (from the design) ----------
  const emptyState = (
    <View style={styles.empty}>
      <Image
        source={require("../../assets/images/empty-requests.png")}
        style={styles.illustration}
        accessibilityLabel="An empty inbox tray with a coffee mug and a wrench"
      />
      <Text style={styles.emptyTitle}>No requests</Text>
      <Text style={styles.emptyText}>
        Time for a coffee. New bookings from drivers will land here — we’ll
        notify you right away.
      </Text>
      <Pressable
        onPress={openProfile}
        style={({ pressed }) => [styles.profileLink, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <MaterialCommunityIcons
          name="storefront-outline"
          size={18}
          color={colors.secondary}
        />
        <Text style={styles.profileLinkText}>Check your workshop profile</Text>
      </Pressable>
    </View>
  );

  // ---------- Body: spinner, error, or the list ----------
  let body;
  if (!user?.workshop_id) {
    body = (
      <View style={styles.center}>
        <Text style={styles.emptyText}>
          This account has no workshop linked to it.
        </Text>
      </View>
    );
  } else if (loading) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  } else if (loadError) {
    body = (
      <View style={styles.center}>
        <MaterialCommunityIcons
          name="wifi-off"
          size={40}
          color={colors.muted}
        />
        <Text style={styles.emptyText}>{loadError}</Text>
        <Button
          mode="outlined"
          onPress={() => {
            setLoading(true);
            loadRequests();
          }}
          textColor={colors.secondary}
        >
          Try again
        </Button>
      </View>
    );
  } else {
    body = (
      <FlatList
        data={requests}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderRequest}
        ListEmptyComponent={emptyState}
        contentContainerStyle={
          requests.length === 0 ? styles.listEmpty : styles.list
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header: workshop name, title, profile + log out buttons */}
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.workshopName} numberOfLines={1}>
            {user?.full_name ?? "Your workshop"}
          </Text>
          <Text style={styles.title}>Requests</Text>
        </View>
        <View style={styles.headerButtons}>
          <Pressable
            onPress={() => navigation.navigate("RequestHistory")}
            style={styles.roundButton}
            accessibilityRole="button"
            accessibilityLabel="Previous requests"
          >
            <MaterialCommunityIcons
              name="history"
              size={20}
              color={colors.text}
            />
          </Pressable>
          <Pressable
            onPress={openProfile}
            style={styles.roundButton}
            accessibilityRole="button"
            accessibilityLabel="Edit workshop profile"
          >
            <MaterialCommunityIcons
              name="storefront-outline"
              size={20}
              color={colors.text}
            />
          </Pressable>
          <Pressable
            onPress={logout}
            style={styles.roundButton}
            accessibilityRole="button"
            accessibilityLabel="Log out"
          >
            <MaterialCommunityIcons
              name="logout"
              size={20}
              color={colors.text}
            />
          </Pressable>
        </View>
      </View>

      {body}

      <Snackbar
        visible={message !== ""}
        onDismiss={() => setMessage("")}
        duration={3000}
      >
        {message}
      </Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 32,
  },
  pressed: { opacity: 0.7 },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#EFEDE7",
  },
  workshopName: { fontSize: 13, fontWeight: "600", color: colors.muted },
  title: { fontSize: 24, fontWeight: "800", color: colors.text },
  headerButtons: { flexDirection: "row", gap: 8 },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#EFEDE7",
    alignItems: "center",
    justifyContent: "center",
  },

  // List
  list: { padding: 20, paddingBottom: 34, gap: 14 },
  listEmpty: { flexGrow: 1 },

  // Card
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EFEDE7",
    padding: 14,
    gap: 12,
    shadowColor: "#1C1C1E",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  thumbEmpty: { alignItems: "center", justifyContent: "center" },
  cardInfo: { flex: 1, minWidth: 0, gap: 4 },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  service: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.text },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 11, fontWeight: "700" },
  car: { fontSize: 13, color: colors.muted },
  plate: { fontWeight: "700", color: colors.text, letterSpacing: 0.5 },
  whenRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  when: { fontSize: 13, fontWeight: "600", color: colors.secondary },

  dividerClip: { height: 2, overflow: "hidden" },
  dividerDashes: {
    height: 6,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.border,
    borderRadius: 1,
  },

  // Actions
  actions: { flexDirection: "row", gap: 10 },
  actionButton: { flex: 1, borderRadius: 12 },
  declineButton: { borderColor: "#D6D3CC", borderWidth: 1.5 },
  completeButton: {
    borderRadius: 12,
    borderColor: colors.secondary,
    borderWidth: 1.5,
  },
  actionContent: { height: 46 },
  actionLabel: { fontSize: 14, fontWeight: "700" },
  closedNote: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
    textAlign: "center",
  },

  // Empty state
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingBottom: 80,
    gap: 14,
  },
  illustration: { width: 230, height: 170 },
  emptyTitle: {
    marginTop: 8,
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    textAlign: "center",
  },
  profileLink: {
    marginTop: 10,
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileLinkText: { fontSize: 14, fontWeight: "700", color: colors.secondary },
});
