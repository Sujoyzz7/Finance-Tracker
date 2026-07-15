import { rtdb } from "./firebase";
import { ref, push, onValue, off, serverTimestamp, set, onDisconnect } from "firebase/database";
import { LiveEvent } from "../types";

/**
 * Pushes a new live activity event to the Firebase Realtime Database
 */
export async function logLiveEvent(
  userId: string,
  type: LiveEvent["type"],
  message: string
) {
  try {
    const eventsRef = ref(rtdb, `users/${userId}/activity_logs`);
    await push(eventsRef, {
      type,
      message,
      timestamp: Date.now() // Standard fallback for robust offline support
    });
  } catch (error) {
    console.error("Failed to write to Realtime Database:", error);
  }
}

/**
 * Subscribes to the live activity feed in Realtime Database
 */
export function subscribeToLiveEvents(
  userId: string,
  onUpdate: (events: LiveEvent[]) => void
) {
  const eventsRef = ref(rtdb, `users/${userId}/activity_logs`);
  
  onValue(eventsRef, (snapshot) => {
    const data = snapshot.val();
    if (!data) {
      onUpdate([]);
      return;
    }

    const eventsList: LiveEvent[] = Object.keys(data).map((key) => ({
      id: key,
      type: data[key].type,
      message: data[key].message,
      timestamp: data[key].timestamp || Date.now()
    }));

    // Sort by timestamp descending
    eventsList.sort((a, b) => b.timestamp - a.timestamp);
    onUpdate(eventsList.slice(0, 30)); // Keep recent 30 events
  });

  return () => {
    off(eventsRef);
  };
}

/**
 * Subscribes to and sets up user presence state tracking
 */
export function setupPresence(
  userId: string,
  onStatusChange: (isOnline: boolean) => void
) {
  const presenceRef = ref(rtdb, `users/${userId}/presence`);
  const connectedRef = ref(rtdb, ".info/connected");

  const listener = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      // Set presence to online
      set(presenceRef, {
        online: true,
        lastSeen: Date.now()
      });

      // When we disconnect, update presence to offline
      onDisconnect(presenceRef).set({
        online: false,
        lastSeen: Date.now()
      });

      onStatusChange(true);
    } else {
      onStatusChange(false);
    }
  });

  return () => {
    off(connectedRef, "value", listener);
  };
}
