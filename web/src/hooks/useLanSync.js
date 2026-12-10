import { useEffect, useRef, useState } from 'react';

const EMPTY = {
  activeMission: null, teams: [], leaderboard: [], liveBroadcast: null,
  revision: 0, updatedAt: null
};

/**
 * Live competition state from server.js over WebSocket, with REST polling
 * as a fallback. Fails quietly (Offline Mode) when no server is running.
 */
export function useLanSync() {
  const [state, setState] = useState(EMPTY);
  const [status, setStatus] = useState('offline');
  const socketRef = useRef(null);

  useEffect(() => {
    let alive = true;
    let socket = null;
    let pollTimer = null;
    let failures = 0;

    const apply = (next) => { if (alive && next) setState({ ...EMPTY, ...next }); };

    const connect = () => {
      if (!alive || socket) return;
      try {
        const proto = location.protocol === 'https:' ? 'wss' : 'ws';
        socket = new WebSocket(`${proto}://${location.host}`);
        socketRef.current = socket;
        socket.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'STATE_SYNC') { apply(msg.state); setStatus('online'); }
          } catch { /* ignore malformed frames */ }
        });
        socket.addEventListener('close', () => { socket = null; socketRef.current = null; });
        socket.addEventListener('error', () => { try { socket?.close(); } catch { /* ignore */ } });
      } catch { /* WebSocket unavailable */ }
    };

    const poll = async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        apply(data.state);
        setStatus('online');
        failures = 0;
        connect();
      } catch {
        failures += 1;
        setStatus('offline');
        if (failures >= 3 && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      }
    };

    poll();
    pollTimer = setInterval(poll, 8000);
    return () => {
      alive = false;
      if (pollTimer) clearInterval(pollTimer);
      try { socket?.close(); } catch { /* ignore */ }
    };
  }, []);

  return { state, status };
}
