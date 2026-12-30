import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import {
  NavigationContainer,
  NavigatorScreenParams,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import LoginScreen from "./src/screens/LoginScreen";
import RegisterScreen from "./src/screens/RegisterScreen";
import WelcomeScreen from "./src/screens/WelcomeScreen";
import WorkshopDetailsScreen from "./src/screens/WorkshopDetailsScreen";
import WorkshopProfileScreen from "./src/screens/WorkshopProfileScreen";
import RequestsScreen from "./src/screens/RequestsScreen";
import RequestDetailsScreen from "./src/screens/RequestDetailsScreen";
import RequestHistoryScreen from "./src/screens/RequestHistoryScreen";
import MainTabs, { MainTabParamList } from "./src/navigation/MainTabs";
import ProfileScreen from "./src/screens/ProfileScreen";
import { colors, theme } from "./src/theme";
import type { Appointment } from "./src/api/client";

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Welcome: undefined; // temp: workshop accounts, until their Requests page exists
  WorkshopProfile: undefined;
  Requests: undefined;
  RequestHistory: undefined; // previous (completed / declined) requests
  RequestDetails: { request: Appointment };
  Bookings: undefined;
  Garage: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined; // the owner's bottom tabs (Home / Garage / Bookings)
  Profile: undefined; // the owner's profile, opened from the avatar on Home
  WorkshopDetails: { workshopId: number; name: string }; // opened from a card on Home
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function RootNavigator() {
  const { user, loading } = useAuth();

  // While the saved login is being read from the device, show a spinner
  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {user === null ? (
        // Logged out: Login, and Register opening on top of it
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      ) : user.role === "owner" ? (
        // Car owners: the tabs (Home first), plus screens that open on top of them
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen
            name="WorkshopDetails"
            component={WorkshopDetailsScreen}
            options={{ headerShown: true, title: "Workshop" }}
          />
          <Stack.Screen name="Profile" component={ProfileScreen} />
        </>
      ) : (
        // Workshops: their incoming booking requests
        <>
          <Stack.Screen name="Requests" component={RequestsScreen} />
          <Stack.Screen
            name="RequestDetails"
            component={RequestDetailsScreen}
          />
          <Stack.Screen
            name="WorkshopProfile"
            component={WorkshopProfileScreen}
          />
          <Stack.Screen
            name="RequestHistory"
            component={RequestHistoryScreen}
          />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <AuthProvider>
          <NavigationContainer>
            <RootNavigator />
          </NavigationContainer>
        </AuthProvider>
        <StatusBar style="dark" />
      </PaperProvider>
    </SafeAreaProvider>
  );
}
