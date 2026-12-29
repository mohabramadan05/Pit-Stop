import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, HelperText, Snackbar, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { getErrorMessage, imageUrl, uploadsApi, workshopsApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "WorkshopProfile">;
type Coords = { latitude: number; longitude: number };

// Resolves with the promise's value, or with null if it takes longer than `ms`
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

// "+48 601234567" -> "601234567"
function localDigits(phone: string | null | undefined): string {
  return (phone ?? "").replace(/^\+48/, "").replace(/\D/g, "");
}

export default function WorkshopProfileScreen({ navigation }: Props) {
  const { user, setUser } = useAuth();
  const workshopId = user?.workshop_id ?? null;

  // ---------- Form state ----------
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  // Either the saved server path ("/uploads/...") or a new local photo ("file:///...") not uploaded yet
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  // ---------- Screen state ----------
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [locating, setLocating] = useState(false);
  const [locatedNow, setLocatedNow] = useState(false); // true right after "Use my current location"
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");

  // Any edit makes the "Saved" button go back to "Save changes"
  const edited = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setSaved(false);
  };

  // ---------- GET /workshops/:id: fill the form ----------
  const loadProfile = async () => {
    if (!workshopId) return;
    setLoading(true);
    try {
      const w = await workshopsApi.getById(workshopId);
      setName(w.name);
      setPhone(localDigits(w.phone ?? user?.phone));
      setAddress(w.address ?? "");
      setCoords(w.latitude != null && w.longitude != null ? { latitude: w.latitude, longitude: w.longitude } : null);
      setPhotoUri(w.photo_url ?? null);
      setLoadError("");
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workshopId]);

  // ---------- Validation (shown after the first "Save" press) ----------
  const errors = {
    name: name.trim().length < 2,
    phone: phone.replace(/\D/g, "").length !== 9,
    address: address.trim().length < 5,
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const show = (field: keyof typeof errors) => submitted && errors[field];

  // ---------- Camera / gallery: workshop photo ----------
  const pickFrom = async (source: "camera" | "library") => {
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setMessage(source === "camera" ? "Camera permission was denied." : "Photo access was denied.");
        return;
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.7,
      };
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets.length > 0) {
        setPhotoUri(result.assets[0].uri);
        setSaved(false);
      }
    } catch (error) {
      console.log("Photo error:", error);
      setMessage("Couldn't open the camera. Try choosing from the gallery.");
    }
  };

  const changePhoto = () => {
    Alert.alert("Workshop photo", "Show car owners what your workshop looks like.", [
      { text: "Take photo", onPress: () => pickFrom("camera") },
      { text: "Choose from gallery", onPress: () => pickFrom("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  // ---------- GPS: update the pin ----------
  const useMyLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setMessage("Location permission was denied.");
        return;
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        setMessage("Location is turned off. Switch it on and try again.");
        return;
      }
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
      setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      setLocatedNow(true);
      setSaved(false);
    } catch (error) {
      console.log("Location error:", error);
      setMessage("Couldn't get your location. Check that location is on.");
    } finally {
      setLocating(false);
    }
  };

  const openInMaps = () => {
    if (coords) {
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${coords.latitude},${coords.longitude}`);
    }
  };

  // ---------- PUT /workshops/:id: save ----------
  const save = async () => {
    setSubmitted(true);
    if (hasErrors || !workshopId || !user) return;

    setSaving(true);
    try {
      const fullPhone = `+48 ${phone.replace(/\D/g, "")}`;

      // A new photo from the camera/gallery is uploaded first; the database gets its server path
      let photoPath = photoUri;
      if (photoUri && photoUri.startsWith("file:")) {
        photoPath = await uploadsApi.uploadImage(photoUri); // POST /uploads
        setPhotoUri(photoPath);
      }

      await workshopsApi.update(workshopId, {
        name: name.trim(),
        phone: fullPhone,
        address: address.trim(),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        photoUrl: photoPath,
      });
      // Keep the saved login in step, so the Requests header shows the new name
      await setUser({ ...user, full_name: name.trim(), phone: fullPhone });
      setSaved(true);
      setLocatedNow(false);
      setMessage("Profile saved");
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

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
        <Text style={styles.headerSmall}>How car owners see you</Text>
        <Text style={styles.headerTitle}>Workshop profile</Text>
      </View>
    </View>
  );

  if (!workshopId || loading || loadError) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        {header}
        <View style={styles.center}>
          {!workshopId ? (
            <Text style={styles.muted}>This account has no workshop linked to it.</Text>
          ) : loading ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : (
            <>
              <MaterialCommunityIcons name="wifi-off" size={40} color={colors.muted} />
              <Text style={[styles.muted, styles.centerText]}>{loadError}</Text>
              <Button mode="outlined" onPress={loadProfile} textColor={colors.secondary}>
                Try again
              </Button>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {header}

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Workshop photo */}
          <View style={styles.photoBox}>
            {photoUri ? (
              <Image source={{ uri: imageUrl(photoUri)! }} style={styles.photo} accessibilityLabel="Workshop photo" />
            ) : (
              <MaterialCommunityIcons name="wrench-outline" size={48} color="#FFFFFF" />
            )}
            <Pressable
              onPress={changePhoto}
              style={({ pressed }) => [styles.photoButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="camera-outline" size={18} color={colors.text} />
              <Text style={styles.photoButtonText}>{photoUri ? "Change photo" : "Add photo"}</Text>
            </Pressable>
          </View>

          {/* Name */}
          <Text style={styles.label}>Workshop name</Text>
          <TextInput
            mode="outlined"
            value={name}
            onChangeText={edited(setName)}
            placeholder="e.g. AutoSerwis Kowalski"
            autoCapitalize="words"
            error={show("name")}
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />
          <HelperText type="error" visible={show("name")}>
            Enter the workshop's name
          </HelperText>

          {/* Phone */}
          <Text style={styles.label}>Phone</Text>
          <View style={styles.phoneRow}>
            <View style={styles.prefix}>
              <Text style={styles.prefixText}>+48</Text>
            </View>
            <TextInput
              mode="outlined"
              value={phone}
              onChangeText={edited(setPhone)}
              placeholder="413 300 400"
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

          {/* Email (read-only) */}
          <Text style={styles.label}>Email</Text>
          <TextInput
            mode="outlined"
            value={user?.email ?? ""}
            editable={false}
            right={<TextInput.Icon icon="lock-outline" color={colors.muted} />}
            style={[styles.input, styles.inputReadOnly]}
            outlineStyle={styles.inputOutline}
            textColor={colors.muted}
          />
          <Text style={styles.hint}>Used to log in, so it can't be changed here.</Text>

          {/* Address */}
          <Text style={[styles.label, styles.spaced]}>Address</Text>
          <TextInput
            mode="outlined"
            value={address}
            onChangeText={edited(setAddress)}
            placeholder="ul. Warszawska 10, Kielce"
            error={show("address")}
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />
          <HelperText type="error" visible={show("address")}>
            Enter the workshop's address
          </HelperText>

          {/* Location on the map */}
          <View style={styles.card}>
            <Pressable
              onPress={openInMaps}
              disabled={!coords}
              style={styles.map}
              accessibilityRole="button"
              accessibilityLabel={coords ? "Open the workshop's location in Maps" : "No location set yet"}
            >
              <View style={[styles.mapRoad, styles.mapRoadA]} />
              <View style={[styles.mapRoad, styles.mapRoadB]} />
              <View style={[styles.mapRoad, styles.mapRoadC]} />
              <MaterialCommunityIcons
                name={coords ? "map-marker" : "map-marker-question-outline"}
                size={40}
                color={coords ? colors.primary : colors.muted}
              />
            </Pressable>
            <View style={styles.coordsRow}>
              <Text style={styles.muted}>
                {coords ? `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}` : "No location set"}
              </Text>
              <Text style={[styles.pinNote, locatedNow && styles.pinNoteNew]}>
                {locatedNow ? "Updated from GPS" : coords ? "Pin set" : ""}
              </Text>
            </View>
            <Button
              mode="outlined"
              icon="crosshairs-gps"
              onPress={useMyLocation}
              loading={locating}
              disabled={locating}
              textColor={colors.secondary}
              style={styles.locationButton}
            >
              Use my current location
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Save */}
      <View style={styles.bottomBar}>
        <Button
          mode="contained"
          icon={saved ? "check" : undefined}
          onPress={save}
          loading={saving}
          disabled={saving}
          buttonColor={saved ? "#DCFCE7" : colors.primary}
          textColor={colors.text}
          style={styles.saveButton}
          contentStyle={styles.saveContent}
          labelStyle={styles.saveLabel}
        >
          {saved ? "Saved" : "Save changes"}
        </Button>
      </View>

      <Snackbar visible={message !== ""} onDismiss={() => setMessage("")} duration={3000}>
        {message}
      </Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 },
  centerText: { textAlign: "center" },
  pressed: { opacity: 0.7 },
  muted: { fontSize: 13, color: colors.muted },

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

  content: { padding: 20, paddingTop: 16, paddingBottom: 24 },

  // Photo
  photoBox: {
    height: 140,
    borderRadius: 16,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 18,
  },
  photo: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  photoButton: {
    position: "absolute",
    right: 12,
    bottom: 12,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  photoButtonText: { fontSize: 13, fontWeight: "700", color: colors.text },

  // Fields
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  spaced: { marginTop: 14 },
  input: { backgroundColor: colors.surface, fontSize: 15 },
  inputReadOnly: { backgroundColor: "#EFEDE7" },
  inputOutline: { borderRadius: 14 },
  hint: { fontSize: 12, color: colors.muted, marginTop: 6 },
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

  // Map card
  card: {
    marginTop: 4,
    padding: 12,
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EFEDE7",
  },
  map: {
    height: 120,
    borderRadius: 12,
    backgroundColor: "#E7E4DC",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  mapRoad: { position: "absolute", backgroundColor: "#FFFFFF" },
  mapRoadA: { left: -20, right: -20, top: 70, height: 12, transform: [{ rotate: "-12deg" }] },
  mapRoadB: { top: -20, bottom: -20, left: 110, width: 9, transform: [{ rotate: "14deg" }] },
  mapRoadC: { top: -20, bottom: -20, right: 70, width: 7, transform: [{ rotate: "-6deg" }] },
  coordsRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  pinNote: { fontSize: 12, fontWeight: "700", color: colors.muted },
  pinNoteNew: { color: "#15803D" },
  locationButton: { borderRadius: 14, borderColor: colors.border },

  // Save
  bottomBar: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: "#EFEDE7",
  },
  saveButton: { borderRadius: 14 },
  saveContent: { height: 54 },
  saveLabel: { fontSize: 16, fontWeight: "700" },
});