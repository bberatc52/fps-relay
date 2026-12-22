const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("OK");
});

const wss = new WebSocketServer({ server });
const rooms = new Map(); // roomCode -> Set<ws>

function leave(ws) {
  const code = ws.room;
  if (!code) return;
  const set = rooms.get(code);
  ws.room = null;
  if (!set) return;
  set.delete(ws);
  for (const peer of set) {
    if (peer.readyState === 1) peer.send(JSON.stringify({ t: "peer_leave" }));
  }
  if (set.size === 0) rooms.delete(code);
}

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.t === "join") {
      const code = String(msg.room || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      if (code.length < 4) return;
      leave(ws);

      const set = rooms.get(code) || new Set();
      if (set.size >= 2) {
        ws.send(JSON.stringify({ t: "full" }));
        return;
      }

      const hadPeer = set.size === 1;
      set.add(ws);
      rooms.set(code, set);
      ws.room = code;
      ws.slot = hadPeer ? 2 : 1;

      ws.send(JSON.stringify({ t: "joined", slot: ws.slot, peer: hadPeer }));
      for (const peer of set) {
        if (peer !== ws && peer.readyState === 1) {
          peer.send(JSON.stringify({ t: "peer_join" }));
        }
      }
      return;
    }

    if (!ws.room) return;
    const set = rooms.get(ws.room);
    if (!set) return;
    for (const peer of set) {
      if (peer !== ws && peer.readyState === 1) {
        peer.send(JSON.stringify(msg));
      }
    }
  });

  ws.on("close", () => leave(ws));
});

server.listen(PORT, () => console.log("Relay listening on", PORT));