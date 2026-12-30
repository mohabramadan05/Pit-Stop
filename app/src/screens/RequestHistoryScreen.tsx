import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Appointment, appointmentsApi, getErrorMessage, workshopsApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "RequestHistory">;
type Filter = "all" | "completed" | "cancelled";

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Declined" },
];

// Status chip colours from the design
const CHIP = {
  completed: { bg: "#DCFCE7", fg: "#15803D", dot: "#16A34A", label: "Completed" },
  cancelled: { bg: "#F3F4F6", fg: "#4B5563", dot: "#9CA3AF", label: "Declined" },
};

// Groups requests by month, newest month first: [{ title: "December 2026", data: [...] }, ...]
function groupByMonth(list: Appointment[]) {
  const groups: { key: string; title: string; data: Appointment[] }[] = [];
  for (const item of list) {
    const d = new Date(item.scheduled_at);
    const key = d.getFullYear() + "-" + d.getMonth();
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, title: MONTHS[d.getMonth()] + " " + d.getFullYear(), data: [] };
      groups.push(group);
    }
    group.data.push(item);
  }
  return groups;
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------
export default function RequestHistoryScreen({ navigation }: Props) {
  const { user } = useAuth();
  const workshopId = user?.workshop_id ?? null;

  const [history, setHistory] = useState<Appointment[]>([]);
  const [rating, setRating] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  // GET /appointments?workshopId=... (only finished ones are kept)
  // and GET /workshops/:id for the average rating
  const load = useCallback(async () => {
    if (!workshopId) return;
    try {
      const [all, workshop] = await Promise.all([
        appointmentsApi.getForWorkshop(workshopId),
        workshopsApi.getById(workshopId),
      ]);
      const finished = all
        .filter((a) => a.status !== "pending" && a.status !== "confirmed")
        .sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime());
      setHistory(finished);
      setRating(workshop.avg_rating > 0 ? workshop.avg_rating : null);
      setLoadError("");
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [workshopId]);

  // Reload whenever the screen comes into view
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const completedCount = history.filter((a) => a.status === "completed").length;
  const declinedCount = history.filter((a) => a.status === "cancelled").length;

  const sections = useMemo(
    () => groupByMonth(filter === "all" ? history : history.filter((a) => a.status === filter)),
    [history, filter]
  );

  // ---------- Header (same on every state) ----------
  const header = (
    <View style={styles.header}>
      <Pressable
        onPress={() => navigation.goBack()}
        style={styles.backButton}
        accessibilityRole="button"
        accessibilityLabel="Back to requests"
      >
        <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
      </Pressable>
      <View style={styles.flex}>
        <Text style={styles.headerSmall} numberOfLines={1}>
          {user?.full_name ?? "Your workshop"}
        </Text>
        <Text style={styles.headerTitle}>Previous requests</Text>
      </View>
    </View>
  );

  // ---------- Summary card + filter (scroll with the list) ----------
  const listTop = (
    <View style={styles.listTop}>
      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>{completedCount}</Text>
          <Text style={styles.summaryLabel}>Completed</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>{declinedCount}</Text>
          <Text style={styles.summaryLabel}>Declined</Text>
        </View>
        <View style={styles.summaryItem}>
          <View style={styles.ratingRow}>
            <Text style={styles.summaryNumber}>{rating != null ? rating.toFixed(1) : "—"}</Text>
            <MaterialCommunityIcons name="star" size={16} color={colors.primary} />
          </View>
          <Text style={styles.summaryLabel}>Rating</Text>
        </View>
      </View>

      <View style={styles.filters} accessibilityRole="tablist">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFilter(f.id)}
              style={[styles.filterButton, active && styles.filterButtonActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.filterText, active ? styles.filterTextActive : null]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // ---------- One row ----------
  const renderItem = ({ item }: { item: Appointment }) => {
    const d = new Date(item.scheduled_at);
    const chip = item.status === "completed" ? CHIP.completed : CHIP.cancelled;
    const isDone = item.status === "completed";
    return (
      <Pressable
        onPress={() => navigation.navigate("RequestDetails", { request: item })}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={item.service_name + ", " + chip.label}
      >
        <View style={styles.dateBox}>
          <Text style={styles.dateDay}>{d.getDate()}</Text>
          <Text style={styles.dateMonth}>{MONTHS[d.getMonth()].slice(0, 3).toUpperCase()}</Text>
        </View>
        <View style={styles.rowInfo}>
          <Text style={styles.service} numberOfLines={1}>
            {item.service_name}
          </Text>
          <Text style={styles.car} numberOfLines={1}>
            {item.make} {item.model} · <Text style={styles.plate}>{item.plate_number}</Text>
          </Text>
        </View>
        <View style={styles.rowRight}>
          <View style={[styles.chip, { backgroundColor: chip.bg }]}>
            <View style={[styles.chipDot, { backgroundColor: chip.dot }]} />
            <Text style={[styles.chipText, { color: chip.fg }]}>{chip.label}</Text>
          </View>
          <Text style={[styles.price, isDone ? null : styles.priceMuted]}>
            {item.price != null ? item.price + " PLN" : "—"}
          </Text>
        </View>
      </Pressable>
    );
  };

  // ---------- Body: spinner, error, or the list ----------
  let body;
  if (!workshopId) {
    body = (
      <View style={styles.center}>
        <Text style={styles.muted}>This account has no workshop linked to it.</Text>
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
        <MaterialCommunityIcons name="wifi-off" size={40} color={colors.muted} />
        <Text style={[styles.muted, styles.centerText]}>{loadError}</Text>
        <Button
          mode="outlined"
          onPress={() => {
            setLoading(true);
            load();
          }}
          textColor={colors.secondary}
        >
          Try again
        </Button>
      </View>
    );
  } else {
    body = (
      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => <Text style={styles.monthTitle}>{section.title}</Text>}
        ListHeaderComponent={listTop}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="history" size={44} color={colors.muted} />
            <Text style={styles.emptyTitle}>
              {history.length === 0 ? "No finished requests yet" : "Nothing in this filter"}
            </Text>
            <Text style={[styles.muted, styles.centerText]}>
              {history.length === 0
                ? "Completed and declined requests will show up here."
                : "Try another filter above."}
            </Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {header}
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 },
  centerText: { textAlign: "center" },
  muted: { fontSize: 14, color: colors.muted },
  pressed: { opacity: 0.7 },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EFEDE7",
  },
  backButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  headerSmall: { fontSize: 13, fontWeight: "600", color: colors.muted },
  headerTitle: { fontSize: 22, fontWeight: "800", color: colors.text },

  list: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 34, flexGrow: 1 },
  listTop: { gap: 14, marginBottom: 6 },

  // Summary
  summary: {
    flexDirection: "row",
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.secondary,
  },
  summaryItem: { flex: 1, gap: 2 },
  summaryNumber: { fontSize: 22, fontWeight: "800", color: "#FFFFFF" },
  summaryLabel: { fontSize: 12, fontWeight: "600", color: "#DDE9EC" },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 4 },

  // Filters
  filters: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: "#EFEDE7" },
  filterButton: { flex: 1, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  filterButtonActive: {
    backgroundColor: colors.surface,
    shadowColor: "#1C1C1E",
    shadowOpacity: 0.08,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  filterText: { fontSize: 14, fontWeight: "700", color: colors.muted },
  filterTextActive: { color: colors.text },

  // Month title
  monthTitle: { marginTop: 14, marginBottom: 10, fontSize: 13, fontWeight: "700", color: colors.muted },

  // Row
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EFEDE7",
    backgroundColor: colors.surface,
  },
  separator: { height: 10 },
  dateBox: {
    width: 48,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#F4F2EC",
    alignItems: "center",
    justifyContent: "center",
  },
  dateDay: { fontSize: 18, fontWeight: "800", color: colors.text, lineHeight: 20 },
  dateMonth: { fontSize: 11, fontWeight: "700", color: colors.muted },
  rowInfo: { flex: 1, minWidth: 0, gap: 3 },
  service: { fontSize: 15, fontWeight: "700", color: colors.text },
  car: { fontSize: 13, color: colors.muted },
  plate: { fontWeight: "700", color: colors.text, letterSpacing: 0.5 },
  rowRight: { alignItems: "flex-end", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, height: 24, paddingHorizontal: 9, borderRadius: 12 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 11, fontWeight: "700" },
  price: { fontSize: 13, fontWeight: "700", color: colors.text },
  priceMuted: { color: colors.muted },

  // Empty
  empty: { alignItems: "center", gap: 8, paddingTop: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
});