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

export type FareSplit = {
  totalFare: number;
  totalPeople: number;
  creatorSharePaise: number;
  riderSharePaise: number;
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
  totalFare?: number | null;
  fareSplit?: FareSplit | null;
  status: string;
  hasExactLocation?: boolean;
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
  totalFare?: number | null;
};

export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export type PublicCreator = {
  id: string;
  name: string;
  firstName: string;
  age: number;
  gender: string;
};

export type PublicRide = Ride & {
  creator: PublicCreator;
  myRequestId?: string | null;
  myRequestStatus?: string | null;
};

export type QuickMessage = {
  id: string;
  role: "requester" | "creator";
  text: string;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
};

export type ChatThreadResponse = {
  joinRequestId: string;
  status: string;
  isCreator: boolean;
  canSend: boolean;
  isFreeChatUnlocked: boolean;
  myConsent: boolean;
  otherConsent: boolean;
  quickMessages: QuickMessage[];
  otherUser: {
    id: string;
    name: string;
  };
  messages: ChatMessage[];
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

export type MyProfile = {
  id: string;
  name: string;
  gender: string;
  age: number;
  phoneNumber: string;
};

async function sendJson<T>(
  method: "POST" | "PATCH",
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
    method,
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

function postJson<T>(path: string, body: object, token?: string): Promise<T> {
  return sendJson<T>("POST", path, body, token);
}

function patchJson<T>(path: string, body: object, token: string): Promise<T> {
  return sendJson<T>("PATCH", path, body, token);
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

export type RadiusSearchParams = {
  pickupLat: number;
  pickupLng: number;
  dropLat?: number;
  dropLng?: number;
  radiusKm: number;
};

export function fetchFindRides(
  token: string,
  search?: RadiusSearchParams | null
): Promise<{ rides: PublicRide[] }> {
  if (!search) {
    return getJson<{ rides: PublicRide[] }>("/rides", token);
  }
  let qs =
    `pickupLat=${search.pickupLat}` +
    `&pickupLng=${search.pickupLng}` +
    `&radiusKm=${search.radiusKm}`;
  if (search.dropLat !== undefined && search.dropLng !== undefined) {
    qs += `&dropLat=${search.dropLat}&dropLng=${search.dropLng}`;
  }
  return getJson<{ rides: PublicRide[] }>(`/rides?${qs}`, token);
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

export function askQuestionOnRide(
  token: string,
  rideId: string
): Promise<{ joinRequest: { id: string; status: string } }> {
  return postJson<{ joinRequest: { id: string; status: string } }>(
    `/requests/rides/${rideId}/ask`,
    {},
    token
  );
}

export function fetchChatMessages(
  token: string,
  joinRequestId: string
): Promise<ChatThreadResponse> {
  return getJson<ChatThreadResponse>(`/chat/${joinRequestId}`, token);
}

export function sendChatMessage(
  token: string,
  joinRequestId: string,
  payload: { text: string } | { quickMessageId: string }
): Promise<{ message: ChatMessage; warning?: string | null }> {
  return postJson<{ message: ChatMessage; warning?: string | null }>(
    `/chat/${joinRequestId}`,
    payload,
    token
  );
}

export function giveFreeChatConsent(
  token: string,
  joinRequestId: string
): Promise<{ isFreeChatUnlocked: boolean; myConsent: boolean }> {
  return postJson<{ isFreeChatUnlocked: boolean; myConsent: boolean }>(
    `/chat/${joinRequestId}/consent`,
    {},
    token
  );
}

export function fetchMyProfile(
  token: string
): Promise<{ profile: MyProfile }> {
  return getJson<{ profile: MyProfile }>("/profile", token);
}

export function updateMyProfile(
  token: string,
  payload: { name: string; gender: string }
): Promise<{ profile: MyProfile }> {
  return patchJson<{ profile: MyProfile }>("/profile", payload, token);
}

export function changeMyPassword(
  token: string,
  payload: { currentPassword: string; newPassword: string }
): Promise<{ ok: boolean }> {
  return postJson<{ ok: boolean }>(
    "/profile/change-password",
    payload,
    token
  );
}

export function blockUser(
  token: string,
  targetUserId: string
): Promise<{ ok: boolean }> {
  return postJson<{ ok: boolean }>("/safety/block", { targetUserId }, token);
}

export function reportUser(
  token: string,
  targetUserId: string,
  reason: string
): Promise<{ ok: boolean }> {
  return postJson<{ ok: boolean }>(
    "/safety/report",
    { targetUserId, reason },
    token
  );
}

export function updateRideFare(
  token: string,
  rideId: string,
  totalFare: number | null
): Promise<{ ride: Ride }> {
  return patchJson<{ ride: Ride }>(
    `/rides/${rideId}/fare`,
    { totalFare },
    token
  );
}
