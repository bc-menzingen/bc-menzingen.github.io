import { shuttleLimit, type Change, type Update } from "./shuttles.ts";

export function socketUrl(endpoint: string) {
  try {
    const url = new URL(endpoint);
    if (
      url.protocol !== "wss:" &&
      !(url.protocol === "ws:" && url.hostname === "127.0.0.1")
    )
      return;
    return url;
  } catch {
    // Invalid configuration. Practice still works locally.
  }
}

export function openSocket(endpoint: string, path?: string) {
  const url = socketUrl(endpoint);
  if (!url) return;
  try {
    if (path) url.pathname = path;
    return new WebSocket(url);
  } catch {
    // WebSockets disabled. Practice still works locally.
  }
}

export function shareShuttles(
  endpoint: string,
  receive: (update: Update) => void,
) {
  let socket: WebSocket | undefined;
  let ready = false;
  let retry: number | undefined;
  let delay = 1000;
  const pending: Change[] = [];

  function connect() {
    if (socket) return;
    const ws = openSocket(endpoint, "/shuttles");
    if (!ws) return;
    socket = ws;
    ws.onmessage = ({ data }) => {
      if (ws !== socket) return;
      const update: Update = JSON.parse(data);
      receive(update);
      if ("snapshot" in update) {
        ready = true;
        delay = 1000;
        // The snapshot replaces local state. Replay gestures made while connecting.
        for (const change of pending.splice(0)) {
          receive(change);
          ws.send(JSON.stringify(change));
        }
      }
    };
    ws.onclose = () => {
      if (ws !== socket) return;
      socket = undefined;
      ready = false;
      pending.length = 0;
      retry = window.setTimeout(connect, delay);
      delay = Math.min(delay * 2, 30000);
    };
  }

  window.addEventListener("pagehide", () => {
    clearTimeout(retry);
    socket?.close();
    socket = undefined;
    ready = false;
    pending.length = 0;
  });
  window.addEventListener("pageshow", connect);
  connect();

  return (change: Change) => {
    if (!socket) return;
    if (ready && socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify(change));
    else if (!ready && pending.length < shuttleLimit) pending.push(change);
  };
}
