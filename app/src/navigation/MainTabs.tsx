import { StyleSheet, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import HomeScreen from "../screens/HomeScreen";
import ComingSoonScreen from "../screens/ComingSoonScreen";
import { colors } from "../theme";

// The names of the tabs. Each one is a screen; `undefined` = it takes no params.
export type MainTabParamList = {
  Home: undefined;
  Garage: undefined;
  Bookings: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

// Which icon belongs to which tab (names come from the Ionicons set).
const ICONS = {
  Home: "home-outline",
  Garage: "car-outline",
  Bookings: "calendar-outline",
} as const;

export default function MainTabs() {
  return (
    <Tab.Navigator
      // screenOptions can be a function: it receives the current `route`, so we can
      // pick a different icon for each tab.
      screenOptions={({ route }) => ({
        headerShown: false, // each screen draws its own header
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
        // `focused` is true for the tab you are on: that's how we draw the orange pill.
        tabBarIcon: ({ focused, color }) => (
          <View style={[styles.iconPill, focused && styles.iconPillActive]}>
            <Ionicons name={ICONS[route.name]} size={22} color={color} />
          </View>
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      {/* Garage and Bookings are not built yet: swap ComingSoonScreen for the real screens. */}
      <Tab.Screen name="Garage" component={ComingSoonScreen} />
      <Tab.Screen name="Bookings" component={ComingSoonScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  iconPill: { width: 56, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  iconPillActive: { backgroundColor: colors.primarySoft },
});