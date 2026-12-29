import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  acceptJoinRequest,
  ChatThreadResponse,
  fetchChatMessages,
  rejectJoinRequest,
  sendChatMessage,
} from "../api";

type Props = {
  token: string;
  currentUserId: string;
  joinRequestId: string | null;
  onClose: () => void;
  onUpdated: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function ChatModal({
  token,
  currentUserId,
  joinRequestId,
  onClose,
  onUpdated,
}: Props) {
  const [thread, setThread] = useState<ChatThreadResponse | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState(false);

  const loadMessages = useCallback(async () => {
    if (!joinRequestId) return;
    try {
      const data = await fetchChatMessages(token, joinRequestId);
      setThread(data);
    } catch {
      // Ignore background poll failures
    }
  }, [token, joinRequestId]);

  useEffect(() => {
    if (!joinRequestId) {
      setThread(null);
      return;
    }
    loadMessages();
    const timer = setInterval(loadMessages, 3000);
    return () => clearInterval(timer);
  }, [joinRequestId, loadMessages]);

  if (!joinRequestId) return null;

  async function handleSend() {
    if (!joinRequestId) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      await sendChatMessage(token, joinRequestId, trimmed);
      setText("");
      await loadMessages();
      onUpdated();
    } catch (err) {
      Alert.alert(
        "Could not send",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setSending(false);
    }
  }

  async function handleAccept() {
    if (!joinRequestId) return;
    setActing(true);
    try {
      await acceptJoinRequest(token, joinRequestId);
      await loadMessages();
      onUpdated();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not accept request."
      );
    } finally {
      setActing(false);
    }
  }

  async function handleReject() {
    if (!joinRequestId) return;
    setActing(true);
    try {
      await rejectJoinRequest(token, joinRequestId);
      await loadMessages();
      onUpdated();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not reject request."
      );
    } finally {
      setActing(false);
    }
  }

  const showCreatorActions =
    thread?.isCreator &&
    (thread.status === "chatting" || thread.status === "pending");

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Top WhatsApp-style Header */}
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={onClose}>
            <Text style={styles.backText}>←</Text>
          </Pressable>

          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {thread ? getInitials(thread.otherUser.name) : "?"}
            </Text>
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.headerName} numberOfLines={1}>
              {thread ? thread.otherUser.name : "Loading..."}
            </Text>
            {thread && (
              <Text style={styles.headerStatus}>Status: {thread.status}</Text>
            )}
          </View>

          {showCreatorActions && (
            <View style={styles.headerActions}>
              <Pressable
                style={[styles.iconButton, styles.acceptIcon]}
                disabled={acting}
                onPress={handleAccept}
                accessibilityLabel="Accept request"
              >
                <Text style={styles.iconText}>✓</Text>
              </Pressable>

              <Pressable
                style={[styles.iconButton, styles.rejectIcon]}
                disabled={acting}
                onPress={handleReject}
                accessibilityLabel="Reject request"
              >
                <Text style={styles.iconText}>✕</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Messages */}
        <FlatList
          style={styles.messagesList}
          contentContainerStyle={styles.messagesContent}
          data={thread?.messages ?? []}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No messages yet. Say hello!
            </Text>
          }
          renderItem={({ item }) => {
            const isMine = item.senderId === currentUserId;
            return (
              <View
                style={[
                  styles.bubble,
                  isMine ? styles.bubbleMine : styles.bubbleTheirs,
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    isMine ? styles.messageTextMine : styles.messageTextTheirs,
                  ]}
                >
                  {item.text}
                </Text>
                <Text
                  style={[
                    styles.timeText,
                    isMine ? styles.timeTextMine : styles.timeTextTheirs,
                  ]}
                >
                  {formatMessageTime(item.createdAt)}
                </Text>
              </View>
            );
          }}
        />

        {/* Input or Locked Notice */}
        {thread?.canSend ? (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder="Type a message..."
              value={text}
              onChangeText={setText}
              multiline
            />
            <Pressable
              style={[
                styles.sendButton,
                (!text.trim() || sending) && styles.sendButtonDisabled,
              ]}
              disabled={!text.trim() || sending}
              onPress={handleSend}
            >
              <Text style={styles.sendText}>Send</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.lockedBar}>
            <Text style={styles.lockedText}>
              {thread?.status === "accepted"
                ? "Request accepted — chat is locked."
                : "Chat is locked."}
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f3f4f6",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 50,
    paddingBottom: 12,
    paddingHorizontal: 12,
    backgroundColor: "#111827",
    gap: 10,
  },
  backButton: {
    padding: 6,
  },
  backText: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "600",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#374151",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
  },
  headerStatus: {
    color: "#d1d5db",
    fontSize: 12,
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  acceptIcon: {
    backgroundColor: "#16a34a",
  },
  rejectIcon: {
    backgroundColor: "#dc2626",
  },
  iconText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: 14,
    gap: 8,
  },
  emptyText: {
    textAlign: "center",
    color: "#6b7280",
    marginTop: 40,
    fontSize: 14,
  },
  bubble: {
    maxWidth: "78%",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleMine: {
    alignSelf: "flex-end",
    backgroundColor: "#111827",
  },
  bubbleTheirs: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  messageText: {
    fontSize: 15,
  },
  messageTextMine: {
    color: "#ffffff",
  },
  messageTextTheirs: {
    color: "#111827",
  },
  timeText: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: "flex-end",
  },
  timeTextMine: {
    color: "#9ca3af",
  },
  timeTextTheirs: {
    color: "#6b7280",
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 10,
    paddingBottom: 24,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
    backgroundColor: "#f9fafb",
  },
  sendButton: {
    backgroundColor: "#111827",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  sendButtonDisabled: {
    opacity: 0.4,
  },
  sendText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  lockedBar: {
    padding: 16,
    paddingBottom: 28,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    alignItems: "center",
  },
  lockedText: {
    color: "#6b7280",
    fontSize: 14,
    fontWeight: "600",
  },
});
