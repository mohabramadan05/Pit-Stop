import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "react-native-paper";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

// Every screen in a navigator receives `route` and `navigation` as props.
// This type says: "I am the WorkshopDetails screen from RootStackParamList",
// so TypeScript knows route.params is { workshopId: number; name: string }.
type Props = NativeStackScreenProps<RootStackParamList, "WorkshopDetails">;

// PLACEHOLDER so tapping a card on Home works. Build the real page here.
// To load the full workshop (with its services) use:
//   workshopsApi.getById(workshopId)   // see src/api/client.ts
export default function WorkshopDetailsScreen({ route }: Props) {
  const { workshopId, name } = route.params; // sent by HomeScreen's navigate(...)

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <View style={styles.content}>
        <Text style={styles.title}>{name}</Text>
        <Text style={styles.text}>Workshop #{workshopId}</Text>
        <Text style={styles.text}>Details page goes here.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, justifyContent: "center", alignItems: "center", gap: 8, padding: 24 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text, textAlign: "center" },
  text: { fontSize: 15, color: colors.muted },
});