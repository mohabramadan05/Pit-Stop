import { useCallback, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, HelperText, Snackbar, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import { authApi, getErrorMessage, imageUrl, uploadsApi, UserStats } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "Profile">;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-05T12:00:00.000Z" -> "Member since Nov 2026"
function memberSince(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return "Member since " + MONTHS[d.getMonth()] + " " + d.getFullYear();
}

// "+48 601234567" -> "601234567"
function localDigits(phone: string | null | undefined): string {
  return (phone ?? "").replace(/^\+48/, "").replace(/\D/g, "");
}

// "Kacper Nowak" -> "KN"
function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function ProfileScreen({ navigation }: Props) {
  const { user, setUser, logout } = useAuth();
  const userId = user?.id ?? null;

  // ---------- Form (starts from the saved login) ----------
  const [name, setName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(localDigits(user?.phone));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");
  // Either the saved server path ("/uploads/...") or a new local photo ("file:///...") not uploaded yet
  const [photoUri, setPhotoUri] = useState<string | null>(user?.avatar_url ?? null);
  const [createdAt, setCreatedAt] = useState<string | null>(user?.created_at ?? null);

  // ---------- GET /users/:id (fresh photo + date) and GET /users/:id/stats ----------
  const [stats, setStats] = useState<UserStats | null>(null);

  const loadData = useCallback(async () => {
    if (!userId) return;
    try {
      const [fresh, counts] = await Promise.all([authApi.getUser(userId), authApi.getStats(userId)]);
      setStats(counts);
      setCreatedAt(fresh.created_at ?? null);
      // Show the saved photo, unless a new one was just picked and not saved yet
      setPhotoUri((current) => (current && current.startsWith("file:") ? current : fresh.avatar_url ?? null));
    } catch {
      setStats(null); // the counters just show "—" if this fails
    }
  }, [userId]);

  // Reload whenever the screen comes into view
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  // ---------- Camera / gallery: profile photo ----------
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
        aspect: [1, 1], // square, for the round avatar
        quality: 0.6,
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
    Alert.alert("Profile photo", "Workshops will see this next to your bookings.", [
      { text: "Take photo", onPress: () => pickFrom("camera") },
      { text: "Choose from gallery", onPress: () => pickFrom("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  // ---------- Validation (shown after the first "Save" press) ----------
  const errors = {
    name: name.trim().length < 2,
    phone: phone.replace(/\D/g, "").length !== 9,
  };
  const hasErrors = errors.name ? true : errors.phone;
  const show = (field: keyof typeof errors) => submitted && errors[field];

  // Any edit makes the "Saved" button go back to "Save changes"
  const onName = (value: string) => {
    setName(value);
    setSaved(false);
  };
  const onPhone = (value: string) => {
    setPhone(value);
    setSaved(false);
  };

  // ---------- PUT /users/:id ----------
  const save = async () => {
    setSubmitted(true);
    if (hasErrors) return;
    if (!user) return;

    setSaving(true);
    try {
      // A new photo is uploaded first (POST /uploads); the database gets its server path
      let photoPath = photoUri;
      if (photoUri && photoUri.startsWith("file:")) {
        photoPath = await uploadsApi.uploadImage(photoUri);
      }

      const updated = await authApi.updateProfile(user.id, {
        fullName: name.trim(),
        phone: "+48 " + phone.replace(/\D/g, ""),
        avatarUrl: photoPath,
      });
      await setUser(updated); // keeps the saved login (and the Home greeting and avatar) in step
      setPhotoUri(updated.avatar_url ?? photoPath);
      setSaved(true);
      setMessage("Profile saved");
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const shownName = name.trim() ? name.trim() : user?.full_name ?? "";

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Back to home"
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>
        <View style={styles.flex}>
          <Text style={styles.headerSmall}>Car owner</Text>
          <Text style={styles.headerTitle}>Your profile</Text>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Avatar + name */}
          <View style={styles.identity}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatar} accessibilityLabel={shownName}>
                {photoUri ? (
                  <Image source={{ uri: imageUrl(photoUri)! }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarText}>{initials(shownName)}</Text>
                )}
              </View>
              <Pressable
                onPress={changePhoto}
                style={({ pressed }) => [styles.cameraButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Change profile photo"
              >
                <MaterialCommunityIcons name="camera-outline" size={18} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>
                {shownName}
              </Text>
              <Text style={styles.muted} numberOfLines={1}>
                {memberSince(createdAt) ?? user?.email}
              </Text>
            </View>
          </View>

          {/* Counters */}
          <View style={styles.counters}>
            <Counter value={stats?.cars} label="Cars" />
            <Counter value={stats?.bookings} label="Bookings" />
            <Counter value={stats?.reviews} label="Reviews" />
          </View>

          {/* Dashed "lane line" divider */}
          <View style={styles.dividerClip}>
            <View style={styles.dividerDashes} />
          </View>

          {/* Full name */}
          <Text style={styles.label}>Full name</Text>
          <TextInput
            mode="outlined"
            value={name}
            onChangeText={onName}
            placeholder="e.g. Kacper Nowak"
            autoCapitalize="words"
            error={show("name")}
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />
          <HelperText type="error" visible={show("name")}>
            Enter your name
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
              onChangeText={onPhone}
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

          {/* Account links */}
          <View style={styles.menu}>
            <MenuRow
              icon="car-outline"
              label="My garage"
              onPress={() => navigation.navigate("Main", { screen: "Garage" })}
            />
            <MenuRow
              icon="calendar-blank-outline"
              label="My bookings"
              onPress={() => navigation.navigate("Main", { screen: "Bookings" })}
            />
            <MenuRow icon="logout" label="Log out" onPress={logout} last />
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

// One counter box: number + label ("—" while loading or if loading failed)
function Counter({ value, label }: { value: number | undefined; label: string }) {
  return (
    <View style={styles.counter}>
      <Text style={styles.counterValue}>{value != null ? value : "—"}</Text>
      <Text style={styles.counterLabel}>{label}</Text>
    </View>
  );
}

// One row of the account menu
function MenuRow(props: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => [styles.menuRow, props.last ? null : styles.menuRowBorder, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <MaterialCommunityIcons name={props.icon} size={20} color={colors.secondary} />
      <Text style={styles.menuText}>{props.label}</Text>
      {props.last ? null : <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  muted: { fontSize: 13, color: colors.muted },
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

  content: { padding: 20, paddingBottom: 24 },

  // Identity
  identity: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 16 },
  avatarWrap: { width: 76, height: 76 },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: { width: 76, height: 76 },
  cameraButton: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: colors.background,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 26, fontWeight: "800", color: "#FFFFFF" },
  name: { fontSize: 20, fontWeight: "800", color: colors.text },

  // Counters
  counters: { flexDirection: "row", gap: 8 },
  counter: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#EFEDE7",
    backgroundColor: colors.surface,
    gap: 2,
  },
  counterValue: { fontSize: 20, fontWeight: "800", color: colors.text },
  counterLabel: { fontSize: 12, fontWeight: "600", color: colors.muted },

  dividerClip: { height: 2, overflow: "hidden", marginVertical: 18 },
  dividerDashes: { height: 6, borderWidth: 2, borderStyle: "dashed", borderColor: colors.border, borderRadius: 1 },

  // Fields
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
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

  // Menu
  menu: {
    marginTop: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EFEDE7",
    backgroundColor: colors.surface,
  },
  menuRow: { height: 52, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: "#EFEDE7" },
  menuText: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },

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