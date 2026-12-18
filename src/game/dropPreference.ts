export const dropPreferenceKey = "badminton-off";

// Read on each drop so changes in another tab also apply immediately.
export function dropsEnabled() {
  try {
    return localStorage.getItem(dropPreferenceKey) !== "1";
  } catch {
    return true;
  }
}
