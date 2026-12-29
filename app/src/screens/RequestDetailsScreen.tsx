import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Appointment, AppointmentStatus, appointmentsApi, getErrorMessage } from "../api/client";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "RequestDetails">;

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
const STATUS_STYLE: Record<AppointmentStatus, { bg: string; fg: string; color: string; label: string; headline: string }> = {
  pending: { bg: "#FEF3C7", fg: "#92400E", color: "#D97706", label: "Pending", headline: "Waiting for your answer" },
  confirmed: { bg: "#DBEAFE", fg: "#1D4ED8", color: "#2563EB", label: "Confirmed", headline: "Accepted · see the customer at the booked time" },
  completed: { bg: "#DCFCE7", fg: "#15803D", color: "#16A34A", label: "Completed", headline: "Done · the owner can now leave a review" },
  cancelled: { bg: "#F3F4F6", fg: "#4B5563", color: "#9CA3AF", label: "Cancelled", headline: "Declined · the owner has been notified" },
};

// Position of each status on the road track (0 = Pending, 1 = Confirmed, 2 = Completed)
const STEP: Record<AppointmentStatus, number> = { pending: 0, confirmed: 1, completed: 2, cancelled: 0 };
const STOPS = ["Pending", "Confirmed", "Completed"];
const STOP_LEFT = ["16.67%", "50%", "83.33%"] as const;
const FILL_WIDTH = ["0%", "50%", "100%"] as const;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "Mon 9 Nov · 10:30"
function formatWhen(iso: string): string {
  const d = new Date(iso);
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} · ${time}`;
}

// "KN" from "Kacper Nowak"
function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------
export default function RequestDetailsScreen({ route, navigation }: Props) {
  // The request comes from the card that was tapped on the Requests page
  const [request, setRequest] = useState<Appointment>(route.params.request);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const status = STATUS_STYLE[request.status];
  const isCancelled = request.status === "cancelled";
  const step = STEP[request.status];

  // PUT /appointments/:id/status
  const changeStatus = async (newStatus: "confirmed" | "cancelled" | "completed") => {
    setBusy(true);
    try {
      const updated = await appointmentsApi.setStatus(request.id, newStatus);
      setRequest((current) => ({ ...current, ...updated }));
      const done = { confirmed: "Request accepted", cancelled: "Request declined", completed: "Marked as completed" };
      setMessage(done[newStatus]);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const callOwner = () => {
    if (request.owner_phone) Linking.openURL(`tel:${request.owner_phone.replace(/\s/g, "")}`);
  };

  const carLine = [request.make, request.model].join(" ") + (request.year ? ` · ${request.year}` : "");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Header: back, service name, status chip */}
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
          <Text style={styles.headerSmall}>Request #{request.id}</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {request.service_name}
          </Text>
        </View>
        <View style={[styles.chip, { backgroundColor: status.bg }]}>
          <View style={[styles.chipDot, { backgroundColor: status.color }]} />
          <Text style={[styles.chipText, { color: status.fg }]}>{status.label}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Issue photo from the owner */}
        {request.issue_photo_url ? (
          <Image
            source={{ uri: request.issue_photo_url }}
            style={styles.photo}
            accessibilityLabel="Issue photo from the owner"
          />
        ) : (
          <View style={[styles.photo, styles.photoEmpty]}>
            <MaterialCommunityIcons name="image-off-outline" size={44} color="#FFB08C" />
            <Text style={styles.photoEmptyText}>No photo added</Text>
          </View>
        )}

        {/* Status: the road track */}
        <View style={styles.card}>
          <Text style={styles.headline}>{status.headline}</Text>
          <View style={styles.track}>
            <View style={styles.road}>
              <View
                style={[
                  styles.roadFill,
                  { width: isCancelled ? "0%" : FILL_WIDTH[step], backgroundColor: status.color },
                ]}
              />
            </View>
            {STOPS.map((label, i) => {
              const reached = isCancelled ? i === 0 : i <= step;
              return (
                <View
                  key={label}
                  style={[styles.stop, { left: STOP_LEFT[i], borderColor: reached ? status.color : "#D6D3CC" }]}
                />
              );
            })}
            <View
              style={[
                styles.carBadge,
                { left: STOP_LEFT[step], backgroundColor: isCancelled ? "#D6D3CC" : colors.primary },
              ]}
            >
              <MaterialCommunityIcons name="car-side" size={24} color={colors.text} />
            </View>
          </View>
          <View style={styles.stopLabels}>
            {STOPS.map((label, i) => {
              const reached = isCancelled ? i === 0 : i <= step;
              return (
                <Text
                  key={label}
                  style={[styles.stopLabel, reached ? styles.stopLabelReached : styles.stopLabelLater]}
                >
                  {label}
                </Text>
              );
            })}
          </View>
        </View>

        {/* Booking facts */}
        <View style={[styles.card, styles.grid]}>
          <Fact label="Date & time" value={formatWhen(request.scheduled_at)} />
          <Fact label="Duration" value={request.duration_min ? `About ${request.duration_min} min` : "—"} />
          <Fact label="Service" value={request.service_name} />
          <Fact label="Price" value={request.price != null ? `${request.price} PLN` : "—"} />
        </View>

        {/* Car */}
        <View style={[styles.card, styles.row]}>
          <View style={[styles.iconTile, { backgroundColor: "#DDE9EC" }]}>
            <MaterialCommunityIcons name="car-side" size={26} color={colors.secondary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.smallLabel}>Car</Text>
            <Text style={styles.bigValue}>{carLine}</Text>
            <Text style={styles.muted}>
              <Text style={styles.plate}>{request.plate_number}</Text>
              {request.mileage != null ? ` · ${request.mileage.toLocaleString("en-US").replace(/,/g, " ")} km` : ""}
            </Text>
          </View>
        </View>

        {/* Customer */}
        <View style={[styles.card, styles.row]}>
          <View style={[styles.avatar]}>
            <Text style={styles.avatarText}>{request.owner_name ? initials(request.owner_name) : "?"}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.smallLabel}>Customer</Text>
            <Text style={styles.bigValue}>{request.owner_name ?? "Unknown"}</Text>
            {request.owner_phone ? <Text style={styles.muted}>{request.owner_phone}</Text> : null}
          </View>
          {request.owner_phone ? (
            <Pressable
              onPress={callOwner}
              style={styles.callButton}
              accessibilityRole="button"
              accessibilityLabel={`Call ${request.owner_name ?? "the customer"}`}
            >
              <MaterialCommunityIcons name="phone-outline" size={20} color={colors.secondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Owner's note */}
        <View style={styles.card}>
          <Text style={styles.smallLabel}>Owner's note</Text>
          <Text style={styles.note}>{request.notes?.trim() ? request.notes : "No note added."}</Text>
        </View>
      </ScrollView>

      {/* Bottom actions */}
      <View style={styles.bottomBar}>
        {request.status === "pending" && (
          <View style={styles.actions}>
            <Button
              mode="outlined"
              onPress={() => changeStatus("cancelled")}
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
              onPress={() => changeStatus("confirmed")}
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
        {request.status === "confirmed" && (
          <Button
            mode="outlined"
            icon="check"
            onPress={() => changeStatus("completed")}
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
        {(request.status === "completed" || isCancelled) && (
          <Text style={styles.closedNote}>
            {isCancelled ? "Declined · the owner has been notified" : "Marked completed · the owner can now leave a review"}
          </Text>
        )}
      </View>

      <Snackbar visible={message !== ""} onDismiss={() => setMessage("")} duration={3000}>
        {message}
      </Snackbar>
    </SafeAreaView>
  );
}

// One label + value pair in the booking facts grid
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.smallLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },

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
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 28, paddingHorizontal: 12, borderRadius: 14 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 12, fontWeight: "700" },

  content: { padding: 20, paddingTop: 16, gap: 14 },

  // Photo
  photo: { width: "100%", height: 180, borderRadius: 16 },
  photoEmpty: { backgroundColor: "#2B2B2E", alignItems: "center", justifyContent: "center", gap: 8 },
  photoEmptyText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  // Cards
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EFEDE7",
    padding: 14,
    gap: 4,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  smallLabel: { fontSize: 12, fontWeight: "600", color: colors.muted },
  bigValue: { fontSize: 15, fontWeight: "700", color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  plate: { fontWeight: "700", color: colors.text, letterSpacing: 0.5 },
  note: { fontSize: 14, lineHeight: 21, color: colors.text },

  // Status track
  headline: { fontSize: 13, fontWeight: "600", color: colors.muted, textAlign: "center", marginBottom: 8 },
  track: { height: 48, position: "relative" },
  road: {
    position: "absolute",
    left: "16.67%",
    right: "16.67%",
    top: 17,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#E7E4DC",
    overflow: "hidden",
  },
  roadFill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  stop: {
    position: "absolute",
    top: 14,
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    borderWidth: 4,
    backgroundColor: colors.surface,
  },
  carBadge: {
    position: "absolute",
    top: 0,
    width: 48,
    height: 48,
    marginLeft: -24,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: "#1C1C1E",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  stopLabels: { flexDirection: "row", marginTop: 8 },
  stopLabel: { flex: 1, textAlign: "center", fontSize: 12 },
  stopLabelReached: { fontWeight: "700", color: colors.text },
  stopLabelLater: { fontWeight: "500", color: colors.muted },

  // Facts grid
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 12, paddingHorizontal: 16 },
  fact: { width: "50%", gap: 2 },
  factValue: { fontSize: 14, fontWeight: "700", color: colors.text },

  // Car / customer
  iconTile: { width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFE4D6",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 16, fontWeight: "800", color: "#9A3412" },
  callButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },

  // Bottom actions
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: "#EFEDE7",
  },
  actions: { flexDirection: "row", gap: 10 },
  actionButton: { flex: 1, borderRadius: 14 },
  declineButton: { borderColor: "#D6D3CC", borderWidth: 1.5 },
  completeButton: { borderRadius: 14, borderColor: colors.secondary, borderWidth: 1.5 },
  actionContent: { height: 52 },
  actionLabel: { fontSize: 15, fontWeight: "700" },
  closedNote: { height: 52, textAlignVertical: "center", textAlign: "center", lineHeight: 52, fontSize: 14, fontWeight: "600", color: colors.muted },
});