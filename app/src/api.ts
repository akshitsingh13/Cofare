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
};

async function postJson<T>(path: string, body: object): Promise<T> {
  const response = await fetch(`${SERVER_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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
