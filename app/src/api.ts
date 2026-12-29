const SERVER_URL = "http://192.168.29.253:3000";

export type AuthUser = {
  id: string;
  name: string;
  gender: string;
  dateOfBirth: string;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};

type ErrorBody = {
  error?: string;
  field?: string;
};

export type Ride = {
  id: string;
  creatorId: string;
  pickupName: string;
  pickupLat: number;
  pickupLng: number;
  dropName: string;
  dropLat: number;
  dropLng: number;
  departFrom: string;
  departTo: string;
  vehicle: string;
  seats: number;
  status: string;
};

export type CreateRidePayload = {
  pickupName: string;
  pickupLat: number;
  pickupLng: number;
  dropName: string;
  dropLat: number;
  dropLng: number;
  departFrom: string;
  departTo: string;
  vehicle: "Auto" | "Cab";
  seats: number;
};

export type PublicCreator = {
  id: string;
  name: string;
  firstName: string;
  age: number;
  gender: string;
};

export type PublicRide = Ride & {
  creator: PublicCreator;
  myRequestStatus?: string | null;
};

export type RideJoinRequest = {
  id: string;
  status: string;
  user: PublicCreator;
};

export type CreatedRideWithRequests = Ride & {
  pendingCount: number;
  requests: RideJoinRequest[];
};

export type MyRequestedRide = {
  id: string;
  status: string;
  ride: PublicRide;
};

export class ApiFieldError extends Error {
  field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

async function postJson<T>(
  path: string,
  body: object,
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${SERVER_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as T & ErrorBody;
  if (!response.ok) {
    throw new ApiFieldError(
      data.error || "Request failed. Please try again.",
      data.field
    );
  }
  return data;
}

async function getJson<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${SERVER_URL}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = (await response.json()) as T & ErrorBody;
  if (!response.ok) {
    throw new Error(data.error || "Request failed. Please try again.");
  }
  return data;
}

export function requestSignupOtp(phoneNumber: string): Promise<{ ok: boolean }> {
  return postJson<{ ok: boolean }>("/auth/signup/request-otp", { phoneNumber });
}

export function verifySignupOtp(payload: {
  name: string;
  dateOfBirth: string;
  gender: string;
  phoneNumber: string;
  password: string;
  otp: string;
}): Promise<AuthResponse> {
  return postJson<AuthResponse>("/auth/signup/verify", payload);
}

export function loginUser(
  phoneNumber: string,
  password: string
): Promise<AuthResponse> {
  return postJson<AuthResponse>("/auth/login", { phoneNumber, password });
}

export function requestForgotPasswordOtp(
  phoneNumber: string
): Promise<{ ok: boolean }> {
  return postJson<{ ok: boolean }>("/auth/forgot-password/request-otp", {
    phoneNumber,
  });
}

export function verifyForgotPasswordOtp(
  phoneNumber: string,
  otp: string
): Promise<{ ok: boolean }> {
  return postJson<{ ok: boolean }>("/auth/forgot-password/verify-otp", {
    phoneNumber,
    otp,
  });
}

export function resetPasswordWithOtp(
  phoneNumber: string,
  otp: string,
  newPassword: string
): Promise<AuthResponse> {
  return postJson<AuthResponse>("/auth/forgot-password/reset", {
    phoneNumber,
    otp,
    newPassword,
  });
}

export function createRide(
  token: string,
  payload: CreateRidePayload
): Promise<{ ride: Ride }> {
  return postJson<{ ride: Ride }>("/rides", payload, token);
}

export function fetchFindRides(
  token: string
): Promise<{ rides: PublicRide[] }> {
  return getJson<{ rides: PublicRide[] }>("/rides", token);
}

export function fetchMyRides(token: string): Promise<{
  createdRides: CreatedRideWithRequests[];
  requestedRides: MyRequestedRide[];
}> {
  return getJson<{
    createdRides: CreatedRideWithRequests[];
    requestedRides: MyRequestedRide[];
  }>("/rides/mine", token);
}

export function cancelRide(
  token: string,
  rideId: string
): Promise<{ ride: Ride }> {
  return postJson<{ ride: Ride }>(`/rides/${rideId}/cancel`, {}, token);
}

export function requestToJoinRide(
  token: string,
  rideId: string
): Promise<{ joinRequest: { id: string; status: string } }> {
  return postJson<{ joinRequest: { id: string; status: string } }>(
    `/requests/rides/${rideId}`,
    {},
    token
  );
}

export function acceptJoinRequest(
  token: string,
  requestId: string
): Promise<{ joinRequest: { id: string; status: string } }> {
  return postJson<{ joinRequest: { id: string; status: string } }>(
    `/requests/${requestId}/accept`,
    {},
    token
  );
}

export function rejectJoinRequest(
  token: string,
  requestId: string
): Promise<{ joinRequest: { id: string; status: string } }> {
  return postJson<{ joinRequest: { id: string; status: string } }>(
    `/requests/${requestId}/reject`,
    {},
    token
  );
}

export function withdrawJoinRequest(
  token: string,
  requestId: string
): Promise<{ joinRequest: { id: string; status: string } }> {
  return postJson<{ joinRequest: { id: string; status: string } }>(
    `/requests/${requestId}/withdraw`,
    {},
    token
  );
}
