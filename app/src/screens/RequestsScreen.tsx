import { Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";

export default function RequestsScreen() {
  const { user, logout } = useAuth();

  const openProfile = () => {};

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.workshopName} numberOfLines={1}>
            {user?.full_name ?? "Your workshop"}
          </Text>
          <Text style={styles.title}>Requests</Text>
        </View>
        <View style={styles.headerButtons}>
          <Pressable
            onPress={openProfile}
            style={styles.roundButton}
            accessibilityRole="button"
            accessibilityLabel="Edit workshop profile"
          >
            <MaterialCommunityIcons name="storefront-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={logout}
            style={styles.roundButton}
            accessibilityRole="button"
            accessibilityLabel="Log out"
          >
            <MaterialCommunityIcons name="logout" size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Empty state */}
      <View style={styles.empty}>
        <Image
          source={require("../../assets/images/empty-requests.png")}
          style={styles.illustration}
          accessibilityLabel="An empty inbox tray with a coffee mug and a wrench"
        />
        <Text style={styles.emptyTitle}>No requests</Text>
        <Text style={styles.emptyText}>
          Time for a coffee. New bookings from drivers will land here — we’ll notify you right away.
        </Text>

        <Pressable
          onPress={openProfile}
          style={({ pressed }) => [styles.profileLink, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="storefront-outline" size={18} color={colors.secondary} />
          <Text style={styles.profileLinkText}>Check your workshop profile</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },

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
  emptyTitle: { marginTop: 8, fontSize: 20, fontWeight: "800", color: colors.text },
  emptyText: { fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: "center" },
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
  pressed: { opacity: 0.7 },
  profileLinkText: { fontSize: 14, fontWeight: "700", color: colors.secondary },
});