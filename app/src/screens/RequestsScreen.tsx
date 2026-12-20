import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Appointment, AppointmentStatus, appointmentsApi, getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";

// Chip colours per status (from the design)
const STATUS_STYLE: Record<AppointmentStatus, { bg: string; fg: string; label: string }> = {
  pending: { bg: "#FEF3C7", fg: "#92400E", label: "Pending" },
  confirmed: { bg: "#DBEAFE", fg: "#1D4ED8", label: "Confirmed" },
  completed: { bg: "#DCFCE7", fg: "#15803D", label: "Completed" },
  cancelled: { bg: "#F3F4F6", fg: "#4B5563", label: "Cancelled" },
};

function formatWhen(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function RequestsScreen() {
  const { user, logout } = useAuth();
  const [requests, setRequests] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  // GET /appointments?workshopId=...
  const load = useCallback(async () => {
    if (!user?.workshop_id) return;
    try {
      setRequests(await appointmentsApi.getForWorkshop(user.workshop_id));
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.workshop_id]);

  useEffect(() => {
    load();
  }, [load]);

  // PUT /appointments/:id/status
  const changeStatus = async (id: number, status: "confirmed" | "cancelled" | "completed") => {
    setBusyId(id);
    try {
      const updated = await appointmentsApi.setStatus(id, status);
      setRequests((list) => list.map((r) => (r.id === id ? updated : r)));
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  if (!user?.workshop_id) {
    return (
      <SafeAreaView style={styles.center}>
        <Text>This account has no workshop linked to it.</Text>
        <Button onPress={logout}>Log out</Button>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header: workshop name, title, log out */}
      <View style={styles.header}>
        <View>
          <Text style={styles.workshopName}>{user.full_name}</Text>
          <Text style={styles.title}>Requests</Text>
        </View>
        <Pressable onPress={logout} style={styles.logout} accessibilityLabel="Log out">
          <MaterialCommunityIcons name="logout" size={20} color={colors.text} />
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.flex} color={colors.primary} />
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={48} color={colors.muted} />
              <Text style={styles.emptyTitle}>No requests yet</Text>
              <Text style={styles.emptyText}>New bookings from car owners will appear here.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const s = STATUS_STYLE[item.status];
            const busy = busyId === item.id;
            return (
              <View style={styles.card}>
                <View style={styles.row}>
                  {item.issue_photo_url ? (
                    <Image source={{ uri: item.issue_photo_url }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbEmpty]}>
                      <MaterialCommunityIcons name="image-outline" size={28} color={colors.secondary} />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <View style={styles.titleRow}>
                      <Text style={styles.service} numberOfLines={1}>{item.service_name}</Text>
                      <View style={[styles.chip, { backgroundColor: s.bg }]}>
                        <Text style={[styles.chipText, { color: s.fg }]}>{s.label}</Text>
                      </View>
                    </View>
                    <Text style={styles.car}>
                      {item.make} {item.model} · <Text style={styles.plate}>{item.plate_number}</Text>
                    </Text>
                    <Text style={styles.when}>{formatWhen(item.scheduled_at)}</Text>
                  </View>
                </View>

                {item.status === "pending" && (
                  <View style={styles.actions}>
                    <Button mode="outlined" style={styles.flex} disabled={busy} textColor={colors.text}
                      onPress={() => changeStatus(item.id, "cancelled")}>Decline</Button>
                    <Button mode="contained" style={styles.flex} loading={busy} disabled={busy}
                      buttonColor={colors.primary} textColor={colors.text}
                      onPress={() => changeStatus(item.id, "confirmed")}>Accept</Button>
                  </View>
                )}
                {item.status === "confirmed" && (
                  <Button mode="outlined" icon="check" loading={busy} disabled={busy} textColor={colors.secondary}
                    onPress={() => changeStatus(item.id, "completed")}>Mark completed</Button>
                )}
                {item.status === "completed" && (
                  <Text style={styles.note}>Marked completed · owner can now leave a review</Text>
                )}
                {item.status === "cancelled" && <Text style={styles.note}>Declined</Text>}
              </View>
            );
          }}
        />
      )}

      <Snackbar visible={message !== ""} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#EFEDE7",
  },
  workshopName: { fontSize: 13, fontWeight: "600", color: colors.muted },
  title: { fontSize: 24, fontWeight: "800", color: colors.text },
  logout: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: "#EFEDE7", alignItems: "center", justifyContent: "center",
  },
  list: { padding: 20, gap: 14, flexGrow: 1 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: "#EFEDE7", padding: 14, gap: 12 },
  row: { flexDirection: "row", gap: 12 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  thumbEmpty: { backgroundColor: "#DDE9EC", alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  service: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.text },
  chip: { borderRadius: 12, paddingHorizontal: 9, height: 24, justifyContent: "center" },
  chipText: { fontSize: 11, fontWeight: "700" },
  car: { fontSize: 13, color: colors.muted, marginTop: 4 },
  plate: { fontWeight: "700", color: colors.text },
  when: { fontSize: 13, fontWeight: "600", color: colors.secondary, marginTop: 4 },
  actions: { flexDirection: "row", gap: 10 },
  note: { fontSize: 13, fontWeight: "600", color: colors.muted, textAlign: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingTop: 80 },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  emptyText: { fontSize: 14, color: colors.muted, textAlign: "center" },
});