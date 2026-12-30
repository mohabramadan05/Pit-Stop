import axios from "axios";

// ------------------------------------------------------------------
// Your laptop's local IP address + the server port.
// Find the IP with `ipconfig` (IPv4 Address). Do NOT use "localhost":
// on the phone, localhost means the phone itself.
// ------------------------------------------------------------------
export const API_URL = "http://192.168.0.101:3000";
// export const API_URL = "http://100.74.29.41:3000"

export const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: { "Content-Type": "application/json" },
});

// ---------- Types (match the JSON the server returns) ----------
export type Role = "owner" | "workshop";
export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  workshop_id: number | null;
  avatar_url?: string | null; // profile photo path, e.g. "/uploads/123.jpg"
  created_at?: string | null; // when the account was made
}

export interface UserStats {
  cars: number;
  bookings: number;
  reviews: number;
}
export interface Car {
  id: number;
  owner_id: number;
  make: string;
  model: string;
  year: number | null;
  plate_number: string;
  mileage: number | null;
  photo_url: string | null;
}

export interface Service {
  id: number;
  workshop_id: number;
  name: string;
  price: number | null;
  duration_min: number | null;
}

export interface Workshop {
  id: number;
  user_id: number;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  avg_rating: number;
  services?: Service[];
  phone?: string | null;
  photo_url?: string | null;
}

export interface Appointment {
  id: number;
  car_id: number;
  workshop_id: number;
  service_id: number;
  scheduled_at: string;
  status: AppointmentStatus;
  notes: string | null;
  issue_photo_url: string | null;
  service_name: string;
  price: number | null;
  workshop_name: string;
  make: string;
  model: string;
  plate_number: string;
  year?: number | null;
  mileage?: number | null;
  duration_min?: number | null;
  owner_name?: string | null;
  owner_phone?: string | null;
}

// ---------- Error helper: turns any request error into a readable message ----------
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const serverMessage = (
      error.response?.data as { error?: string } | undefined
    )?.error;
    if (serverMessage) return serverMessage;
    if (!error.response)
      return "Can't reach the server. Check the IP in client.ts and that you're on the same Wi-Fi.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

// ---------- Images ----------
// Turns a photo path from the database ("/uploads/123.jpg") into a full URL the phone can load.
// Local files from the camera ("file:///...") and full URLs are returned as they are.
export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|file:|content:)/.test(path)) return path;
  return `${API_URL}${path}`;
}

export const uploadsApi = {
  // POST /uploads: sends a photo from the camera or gallery to the server.
  // Returns the path to save in the database, e.g. "/uploads/1767044400000-123456.jpg".
  uploadImage: async (localUri: string): Promise<string> => {
    const name = localUri.split("/").pop() ?? "photo.jpg";
    const ext = name.split(".").pop()?.toLowerCase();
    const type =
      ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : "image/jpeg";

    const form = new FormData();
    // React Native's FormData takes { uri, name, type } for a file
    form.append("photo", { uri: localUri, name, type } as unknown as Blob);

    // axios, not fetch: in Expo SDK 58 the global fetch can't send { uri } files,
    // but axios uses React Native's own networking, which can.
    const response = await api.post<{ url: string }>("/uploads", form, {
      headers: { "Content-Type": "multipart/form-data" },
      transformRequest: (data) => data, // send the FormData as it is
      timeout: 30000, // photos can take longer than normal requests
    });
    return response.data.url;
  },
};

// ---------- Auth & users ----------
export const authApi = {
  login: (email: string, password: string) =>
    api.post<User>("/auth/login", { email, password }).then((r) => r.data),

  register: (data: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role: Role;
    address?: string;
    latitude?: number;
    longitude?: number;
  }) => api.post<User>("/auth/register", data).then((r) => r.data),

  updateProfile: (
    id: number,
    data: { fullName: string; phone?: string; avatarUrl?: string | null },
  ) => api.put<User>("/users/" + id, data).then((r) => r.data),

  getUser: (id: number) => api.get<User>("/users/" + id).then((r) => r.data),

  getStats: (id: number) =>
    api.get<UserStats>("/users/" + id + "/stats").then((r) => r.data),

  deleteAccount: (id: number) => api.delete(`/users/${id}`),
};

// ---------- Workshops ----------
export const workshopsApi = {
  getAll: () => api.get<Workshop[]>("/workshops").then((r) => r.data),
  getById: (id: number) =>
    api.get<Workshop>(`/workshops/${id}`).then((r) => r.data),
  update: (
    id: number,
    data: {
      name: string;
      phone: string;
      address: string;
      latitude?: number | null;
      longitude?: number | null;
      photoUrl?: string | null;
    },
  ) => api.put<Workshop>(`/workshops/${id}`, data).then((r) => r.data),
};

// ---------- Cars ----------
export type CarInput = {
  make: string;
  model: string;
  year?: number;
  plateNumber: string;
  mileage?: number;
  photoUrl?: string;
};

export const carsApi = {
  getMine: (ownerId: number) =>
    api.get<Car[]>("/cars", { params: { ownerId } }).then((r) => r.data),
  create: (ownerId: number, car: CarInput) =>
    api.post<Car>("/cars", { ownerId, ...car }).then((r) => r.data),
  update: (id: number, car: CarInput) =>
    api.put<Car>(`/cars/${id}`, car).then((r) => r.data),
  remove: (id: number) => api.delete(`/cars/${id}`),
};

// ---------- Appointments ----------
export const appointmentsApi = {
  getForOwner: (ownerId: number) =>
    api
      .get<Appointment[]>("/appointments", { params: { ownerId } })
      .then((r) => r.data),
  getForWorkshop: (workshopId: number) =>
    api
      .get<Appointment[]>("/appointments", { params: { workshopId } })
      .then((r) => r.data),
  create: (data: {
    carId: number;
    workshopId: number;
    serviceId: number;
    scheduledAt: string; // e.g. "2026-11-25T10:00"
    notes?: string;
    issuePhotoUrl?: string;
  }) => api.post<Appointment>("/appointments", data).then((r) => r.data),
  setStatus: (id: number, status: Exclude<AppointmentStatus, "pending">) =>
    api
      .put<Appointment>(`/appointments/${id}/status`, { status })
      .then((r) => r.data),
  remove: (id: number) => api.delete(`/appointments/${id}`),
};

// ---------- Reviews ----------
export const reviewsApi = {
  create: (appointmentId: number, rating: number, comment?: string) =>
    api.post("/reviews", { appointmentId, rating, comment }),
  remove: (id: number) => api.delete(`/reviews/${id}`),
};
