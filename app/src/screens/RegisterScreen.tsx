import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, HelperText, Snackbar, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Location from "expo-location";
import { authApi, getErrorMessage, Role } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

type Nav = NativeStackNavigationProp<RootStackParamList, "Register">;

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

// Resolves with the promise's value, or with null if it takes longer than `ms`
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export default function RegisterScreen() {
  const navigation = useNavigation<Nav>();
  const { setUser } = useAuth();

  // ---------- Form state ----------
  const [role, setRole] = useState<Role>("owner");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Workshop only: address + map position (from the phone's GPS)
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");

  const isWorkshop = role === "workshop";

  // ---------- Validation (errors appear after the first "Create account" press) ----------
  const phoneDigits = phone.replace(/\D/g, "");
  const errors = {
    name: name.trim().length < 2,
    email: !EMAIL_REGEX.test(email.trim()),
    phone: phoneDigits.length !== 9, // Polish numbers: 9 digits after +48
    password: password.length < 8,
    address: isWorkshop && address.trim().length < 5,
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const show = (field: keyof typeof errors) => submitted && errors[field];

  // ---------- GPS: fill the workshop's position (and address, if empty) ----------
  const useMyLocation = async () => {
    setLocating(true);
    let found: { latitude: number; longitude: number } | null = null;
    try {
      // 1. Ask for permission
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setMessage("Location permission was denied. Allow it in the phone's settings for Expo Go.");
        return;
      }

      // 2. Check that location (GPS) is switched on
      if (!(await Location.hasServicesEnabledAsync())) {
        setMessage("Location is turned off. Switch it on in the phone's quick settings and try again.");
        return;
      }

      // 3. Get the position: a recent saved fix is instant; otherwise ask the GPS,
      //    but give up after 15 s instead of spinning forever (common indoors / on emulators)
      let position = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 });
      if (!position) {
        position = await withTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          15000
        );
      }
      if (!position) {
        setMessage("No GPS signal yet. Move near a window and try again.");
        return;
      }

      found = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setCoords(found);
    } catch (error) {
      console.log("Location error:", error);
      setMessage("Couldn't get your location. Check that location is on and try again.");
      return;
    } finally {
      setLocating(false);
    }

    // 4. Optional: turn the coordinates into a street address.
    //    Kept separate, so if this fails the saved position is still kept.
    if (found && address.trim() === "") {
      try {
        const [place] = await Location.reverseGeocodeAsync(found);
        if (place) {
          const street = [place.street, place.streetNumber].filter(Boolean).join(" ");
          const line = [street, place.city].filter(Boolean).join(", ");
          if (line) setAddress(line);
        }
      } catch (error) {
        console.log("Address lookup failed (position is still saved):", error);
      }
    }
  };

  // ---------- Submit: POST /auth/register ----------
  const handleRegister = async () => {
    setSubmitted(true);
    if (hasErrors) return;

    setLoading(true);
    try {
      const newUser = await authApi.register({
        fullName: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: `+48 ${phoneDigits}`,
        role,
        ...(isWorkshop && {
          address: address.trim(),
          latitude: coords?.latitude,
          longitude: coords?.longitude,
        }),
      });
      // Logs the new user in; App.tsx then switches to the logged-in screens
      await setUser(newUser);
    } catch (error) {
      const text = getErrorMessage(error);
      // Oracle's "unique constraint" error means the email is already registered
      setMessage(text.includes("ORA-00001") ? "An account with this email already exists." : text);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Back arrow */}
        <View style={styles.header}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Heading */}
          <View style={styles.heading}>
            <Text style={styles.title}>Create account</Text>
            <Text style={styles.subtitle}>Join PitStop in under a minute.</Text>
          </View>

          {/* Role toggle: Car owner / Workshop */}
          <Text style={styles.label}>I am a…</Text>
          <View style={styles.roleTrack}>
            <RoleOption
              icon="car-side"
              label="Car owner"
              selected={!isWorkshop}
              onPress={() => setRole("owner")}
            />
            <RoleOption
              icon="wrench-outline"
              label="Workshop"
              selected={isWorkshop}
              onPress={() => setRole("workshop")}
            />
          </View>

          {/* Name (label changes with the role) */}
          <Text style={styles.label}>{isWorkshop ? "Workshop name" : "Full name"}</Text>
          <TextInput
            mode="outlined"
            value={name}
            onChangeText={setName}
            placeholder={isWorkshop ? "e.g. AutoSerwis Kowalski" : "e.g. Kacper Nowak"}
            autoCapitalize="words"
            error={show("name")}
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />
          <HelperText type="error" visible={show("name")}>
            Enter {isWorkshop ? "the workshop's name" : "your name"}
          </HelperText>

          {/* Email */}
          <Text style={styles.label}>Email</Text>
          <TextInput
            mode="outlined"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            error={show("email")}
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />
          <HelperText type="error" visible={show("email")}>
            Enter a valid email address
          </HelperText>

          {/* Phone with fixed +48 prefix */}
          <Text style={styles.label}>Phone</Text>
          <View style={styles.phoneRow}>
            <View style={styles.prefix}>
              <Text style={styles.prefixText}>+48</Text>
            </View>
            <TextInput
              mode="outlined"
              value={phone}
              onChangeText={setPhone}
              placeholder="601 234 567"
              keyboardType="phone-pad"
              maxLength={11}
              error={show("phone")}
              style={[styles.input, styles.flex]}
              outlineStyle={styles.inputOutline}
            />
          </View>
          <HelperText type="error" visible={show("phone")}>
            Enter a 9-digit phone number
          </HelperText>

          {/* Workshop only: address + GPS position */}
          {isWorkshop && (
            <>
              <Text style={styles.label}>Address</Text>
              <TextInput
                mode="outlined"
                value={address}
                onChangeText={setAddress}
                placeholder="ul. Warszawska 10, Kielce"
                error={show("address")}
                style={styles.input}
                outlineStyle={styles.inputOutline}
              />
              <HelperText type="error" visible={show("address")}>
                Enter the workshop's address
              </HelperText>

              <Button
                mode="outlined"
                icon={coords ? "map-marker-check" : "crosshairs-gps"}
                onPress={useMyLocation}
                loading={locating}
                disabled={locating}
                textColor={colors.secondary}
                style={styles.locationButton}
              >
                {coords ? "Location saved" : "Use my current location"}
              </Button>
              <Text style={styles.hint}>
                {coords
                  ? `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)} · car owners will see how far you are`
                  : "So car owners can see how far away your workshop is."}
              </Text>
            </>
          )}

          {/* Password */}
          <Text style={styles.label}>Password</Text>
          <TextInput
            mode="outlined"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            right={
              <TextInput.Icon
                icon={showPassword ? "eye-off-outline" : "eye-outline"}
                color={colors.muted}
                onPress={() => setShowPassword((prev) => !prev)}
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              />
            }
            error={show("password")}
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />
          <HelperText type="error" visible={show("password")}>
            Use at least 8 characters
          </HelperText>

          <View style={styles.flex} />

          {/* Actions */}
          <Button
            mode="contained"
            onPress={handleRegister}
            loading={loading}
            disabled={loading}
            buttonColor={colors.primary}
            textColor={colors.text}
            style={styles.button}
            contentStyle={styles.buttonContent}
            labelStyle={styles.buttonLabel}
          >
            Create account
          </Button>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Pressable onPress={() => navigation.goBack()}>
              <Text style={styles.link}>Log in</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Snackbar visible={message !== ""} onDismiss={() => setMessage("")} duration={3500}>
        {message}
      </Snackbar>
    </SafeAreaView>
  );
}

// One half of the Car owner / Workshop toggle
function RoleOption(props: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      style={[styles.roleOption, props.selected && styles.roleOptionSelected]}
    >
      <MaterialCommunityIcons
        name={props.icon}
        size={18}
        color={props.selected ? colors.text : colors.muted}
      />
      <Text style={[styles.roleText, { color: props.selected ? colors.text : colors.muted }]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },

  header: { paddingHorizontal: 12, paddingTop: 4 },
  backButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },

  content: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 32 },
  heading: { marginTop: 4, marginBottom: 24, gap: 6 },
  title: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, color: colors.muted },

  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  input: { backgroundColor: colors.surface, fontSize: 15 },
  inputOutline: { borderRadius: 14 },

  roleTrack: {
    flexDirection: "row",
    gap: 6,
    padding: 4,
    backgroundColor: "#EFEDE7",
    borderRadius: 16,
    marginBottom: 20,
  },
  roleOption: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  roleOptionSelected: {
    backgroundColor: colors.surface,
    shadowColor: "#1C1C1E",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  roleText: { fontSize: 14, fontWeight: "700" },

  phoneRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  prefix: {
    height: 50, // matches the visible box of Paper's outlined input
    marginTop: 6, // Paper draws its outline 6px from the top
    paddingHorizontal: 14,
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  prefixText: { fontSize: 15, fontWeight: "600", color: colors.text },

  locationButton: { borderRadius: 14, borderColor: colors.border, marginTop: 4 },
  hint: { fontSize: 12, color: colors.muted, marginTop: 6, marginBottom: 16 },

  button: { borderRadius: 14, marginTop: 16 },
  buttonContent: { height: 54 },
  buttonLabel: { fontSize: 16, fontWeight: "700" },

  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 18 },
  footerText: { fontSize: 14, color: colors.muted },
  link: { color: colors.secondary, fontSize: 14, fontWeight: "700" },
});
