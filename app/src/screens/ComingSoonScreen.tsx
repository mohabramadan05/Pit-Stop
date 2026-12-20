import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "react-native-paper";
import { useRoute } from "@react-navigation/native";
import { colors } from "../theme";

// TEMPORARY screen for tabs that nobody has built yet (Garage, Bookings).
// In MainTabs.tsx, replace `component={ComingSoonScreen}` with the real screen.
export default function ComingSoonScreen() {
  const route = useRoute(); // route.name is the tab's name, e.g. "Garage"

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>{route.name}</Text>
        <Text style={styles.text}>This page is not built yet.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, justifyContent: "center", alignItems: "center", gap: 8, padding: 24 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text },
  text: { fontSize: 15, color: colors.muted },
});