import { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { AuthResponse, requestSignupOtp, verifySignupOtp } from "../api";

type Props = {
  onSuccess: (auth: AuthResponse) => void;
  onSwitchToLogin: () => void;
};

const GENDERS = ["Male", "Female", "Other"];

function padTwo(num: number): string {
  return String(num).padStart(2, "0");
}

function getDefaultPickerDate(): Date {
  const today = new Date();
  return new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
}

function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;
}

function isAdultDate(dob: Date): boolean {
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < dob.getDate())
  ) {
    age--;
  }
  return age >= 18;
}

export function SignUpScreen({ onSuccess, onSwitchToLogin }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Page 1 fields (kept in memory for next pages)
  const [name, setName] = useState("");
  const [dobDate, setDobDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [gender, setGender] = useState("");

  // Page 2 fields
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Page 3 field
  const [otp, setOtp] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleDateChange(event: DateTimePickerEvent, selectedDate?: Date) {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }
    if (event.type === "set" && selectedDate) {
      setDobDate(selectedDate);
    }
  }

  function handleNext() {
    setError("");
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!dobDate) {
      setError("Please select your date of birth.");
      return;
    }
    if (!isAdultDate(dobDate)) {
      setError("You must be at least 18 years old to sign up.");
      return;
    }
    if (!gender) {
      setError("Please select your gender.");
      return;
    }
    setStep(2);
  }

  async function handleCreateAccount() {
    setError("");
    const digits = phoneNumber.replace(/\D/g, "");
    if (digits.length !== 10) {
      setError("Enter a valid 10-digit phone number.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await requestSignupOtp(digits);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    setError("");
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit OTP printed in your server terminal.");
      return;
    }

    setLoading(true);
    try {
      const auth = await verifySignupOtp({
        name: name.trim(),
        dateOfBirth: dobDate ? formatIsoDate(dobDate) : "",
        gender,
        phoneNumber: phoneNumber.replace(/\D/g, ""),
        password,
        otp: otp.trim(),
      });
      onSuccess(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Sign Up</Text>
      <Pressable onPress={onSwitchToLogin}>
        <Text style={styles.switchText}>
          Already have an account? Click here to Login
        </Text>
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {step === 1 && (
        <View style={styles.form}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Your full name"
            value={name}
            onChangeText={setName}
          />

          <Text style={styles.label}>Date of Birth (DD-MM-YYYY)</Text>
          <View style={styles.dobRow}>
            <Pressable
              style={styles.dobBox}
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={styles.dobBoxLabel}>Day</Text>
              <Text style={dobDate ? styles.dobValue : styles.dobPlaceholder}>
                {dobDate ? padTwo(dobDate.getDate()) : "DD"}
              </Text>
            </Pressable>

            <Text style={styles.dobDash}>-</Text>

            <Pressable
              style={styles.dobBox}
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={styles.dobBoxLabel}>Month</Text>
              <Text style={dobDate ? styles.dobValue : styles.dobPlaceholder}>
                {dobDate ? padTwo(dobDate.getMonth() + 1) : "MM"}
              </Text>
            </Pressable>

            <Text style={styles.dobDash}>-</Text>

            <Pressable
              style={[styles.dobBox, styles.dobYearBox]}
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={styles.dobBoxLabel}>Year</Text>
              <Text style={dobDate ? styles.dobValue : styles.dobPlaceholder}>
                {dobDate ? String(dobDate.getFullYear()) : "YYYY"}
              </Text>
            </Pressable>

            <Pressable
              style={styles.calendarIconButton}
              onPress={() => setShowDatePicker(true)}
              accessibilityLabel="Open calendar"
            >
              <Text style={styles.calendarIcon}>📅</Text>
            </Pressable>
          </View>

          {showDatePicker && (
            <View>
              <DateTimePicker
                value={dobDate ?? getDefaultPickerDate()}
                mode="date"
                display={Platform.OS === "ios" ? "inline" : "calendar"}
                maximumDate={new Date()}
                onChange={handleDateChange}
              />
              {Platform.OS === "ios" && (
                <Pressable
                  style={styles.calendarButton}
                  onPress={() => setShowDatePicker(false)}
                >
                  <Text style={styles.calendarButtonText}>Done</Text>
                </Pressable>
              )}
            </View>
          )}

          <Text style={styles.label}>Gender</Text>
          <View style={styles.genderRow}>
            {GENDERS.map((option) => (
              <Pressable
                key={option}
                style={[
                  styles.genderButton,
                  gender === option && styles.genderButtonSelected,
                ]}
                onPress={() => setGender(option)}
              >
                <Text
                  style={[
                    styles.genderText,
                    gender === option && styles.genderTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable style={styles.button} onPress={handleNext}>
            <Text style={styles.buttonText}>Next</Text>
          </Pressable>
        </View>
      )}

      {step === 2 && (
        <View style={styles.form}>
          <Text style={styles.label}>Phone Number (10 digits)</Text>
          <TextInput
            style={styles.input}
            placeholder="9876543210"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              placeholder="At least 6 characters"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <Pressable
              style={styles.toggleButton}
              onPress={() => setShowPassword((prev) => !prev)}
            >
              <Text style={styles.toggleText}>
                {showPassword ? "Hide" : "Show"}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Confirm Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Re-type your password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
            />
            <Pressable
              style={styles.toggleButton}
              onPress={() => setShowConfirmPassword((prev) => !prev)}
            >
              <Text style={styles.toggleText}>
                {showConfirmPassword ? "Hide" : "Show"}
              </Text>
            </Pressable>
          </View>

          <Pressable
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleCreateAccount}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "Sending OTP..." : "Create account"}
            </Text>
          </Pressable>

          <Pressable onPress={() => setStep(1)}>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        </View>
      )}

      {step === 3 && (
        <View style={styles.form}>
          <Text style={styles.info}>
            Enter the 6-digit OTP shown in your server terminal.
          </Text>
          <TextInput
            style={styles.input}
            placeholder="123456"
            value={otp}
            onChangeText={setOtp}
            keyboardType="number-pad"
            maxLength={6}
          />

          <Pressable
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleVerifyOtp}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "Verifying..." : "Verify OTP"}
            </Text>
          </Pressable>

          <Pressable onPress={() => setStep(2)}>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 8,
  },
  switchText: {
    color: "#2563eb",
    marginBottom: 20,
  },
  error: {
    color: "#dc2626",
    marginBottom: 12,
  },
  info: {
    color: "#374151",
    marginBottom: 12,
  },
  form: {
    gap: 10,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 6,
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    marginBottom: 6,
  },
  passwordInput: {
    flex: 1,
    padding: 12,
    fontSize: 16,
  },
  toggleButton: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toggleText: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "600",
  },
  dobRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dobBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  dobYearBox: {
    flex: 1.4,
  },
  dobBoxLabel: {
    fontSize: 11,
    color: "#6b7280",
  },
  dobValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  dobPlaceholder: {
    fontSize: 16,
    color: "#9ca3af",
  },
  dobDash: {
    fontSize: 18,
    color: "#6b7280",
    fontWeight: "600",
  },
  calendarIconButton: {
    borderWidth: 1,
    borderColor: "#111827",
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarIcon: {
    fontSize: 20,
  },
  calendarButton: {
    borderWidth: 1,
    borderColor: "#111827",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
    marginBottom: 6,
  },
  calendarButtonText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "600",
  },
  genderRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  genderButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  genderButtonSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  genderText: {
    color: "#111827",
    fontWeight: "500",
  },
  genderTextSelected: {
    color: "#ffffff",
  },
  button: {
    backgroundColor: "#111827",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  backText: {
    color: "#6b7280",
    textAlign: "center",
    marginTop: 12,
  },
});
