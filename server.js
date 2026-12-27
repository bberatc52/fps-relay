const http = require("http");
const { randomUUID } = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("OK");
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });
const names = new Map(); // ad anahtarı -> adı tutan bağlantı (sunucu geneli)
const rooms = new Map(); // kod -> { code, public, hostId, nextId, settings, players: Map, match }

const MODES = [1, 2, 3, 5, 10];
const DIFFS = ["easy", "normal", "hard"];
const MAPS = ["arena", "kasbah", "ucurum"]; // ilk harita varsayılan
const MAP_HALF = { kasbah: 40, ucurum: 40 }; // yarı genişlik; yazılmayan haritalar 32 (index.html MAPS.half ile aynı olmalı)
const ENTER_TIMEOUT_MS = 20000; // herkesin oyuna girmesi için en uzun bekleme
const ROUND_END_MS = 5000;
// tur süresi moda göre (saniye)
const roundTimeMs = (mode) => Number(process.env.ROUND_TIME_MS) || ({ 1: 60, 2: 90, 3: 120, 5: 150, 10: 180 })[mode] * 1000;
const MAX_ARMOR = 50; // index.html'deki en yüksek zırh
const DIE_GRACE_MS = 2000; // ölümcül hasardan sonra istemcinin "die" göndermesi için süre
// Yalnızca maç içinde anlamlı mesajlar: güncel maç kimliğini (mid) taşımak zorunda
const IN_MATCH = new Set(["loadout", "state", "shot", "nade", "hit", "drop", "pickup", "die", "req", "gift", "refund", "ping", "pad"]);
const DEFAULTS = { map: MAPS[0], mode: 1, limit: 5, money: 800, buyTime: 15, hp: 100, ff: false, barrier: true, bots: false, diff: "normal" };

// Silah sınırları: [taban hasar, atış aralığı (sn), saçma, mesafe düşüşü]. index.html'deki BALANCE ile aynı tutulmalı!
const WEAPONS = {
  SPARK: [24, 0.2, 1, [12, 30, 0.7]], THORN: [15, 0.09, 1, [8, 25, 0.55]], WHISPER: [30, 0.15, 1, [20, 45, 0.83]],
  ARBITER: [55, 0.45, 1, [15, 35, 0.75]], BUZZ: [14, 0.065, 1, [8, 25, 0.55]], DOWNPOUR: [17, 0.075, 1, [10, 30, 0.6]],
  BREACHER: [13, 0.85, 8], CYCLONE: [10, 0.38, 8], FALCON: [90, 1.1, 1, [35, 60, 0.9]],
  HARPOON: [50, 0.28, 1, [30, 55, 0.85]], TEMPEST: [27, 0.105, 1, [25, 50, 0.85]], SLEDGE: [22, 0.1, 1, [20, 45, 0.75]],
  DOOMSDAY: [22, 0.075, 1, [20, 45, 0.75]], PINNACLE: [150, 1.4, 1],
};
const HEAD_MULT = 2.4;
const KNIFE_NAME = "COMMANDO KNIFE";
const KNIFE_RATE = 0.45;
const KNIFE_RANGE = 6; // 2.4 m erişim + gövde + gecikme payı
const NADE_NAME = "EL BOMBASI";
const NADE_MIN_MS = 1200; // fitil: bot 1.7, oyuncu 2.2 sn; daha erken patlama olamaz
const NADE_WINDOW_MS = 5000;
const RATE_SLACK_MS = 800; // ağda yığılıp birlikte gelen paketler için pay
const LAG_DIST = 4; // konum gecikmesi payı (m)

// Bu isabette kabul edilebilecek en yüksek ham hasar; imkânsızsa 0
function maxDamage(match, from, to, msg) {
  const dist = from.pos && to.pos ? Math.hypot(from.pos.x - to.pos.x, from.pos.z - to.pos.z) : 0;
  const now = Date.now();
  if (msg.name === NADE_NAME) {
    // önce bomba atılmış olmalı; her bomba her hedefe bir kez hasar verir
    const nade = (match.nades.get(from.id) || []).find((n) => now - n.at >= NADE_MIN_MS && now - n.at < NADE_WINDOW_MS && !n.hit.has(to.id));
    if (!nade) return 0;
    nade.hit.add(to.id);
    return 100;
  }
  let cap, rate;
  if (msg.name === KNIFE_NAME) {
    if (dist > KNIFE_RANGE) return 0;
    cap = 270; // ağır saplama 75, sırttan x2, kafa x1.8
    rate = KNIFE_RATE;
  } else {
    if (!Object.hasOwn(WEAPONS, msg.name)) return 0;
    const [dmg, interval, pellets, fall] = WEAPONS[msg.name];
    const d = Math.max(0, dist - LAG_DIST);
    let k = 1;
    if (pellets > 1) k = Math.min(1, Math.max(0.3, 1.3 - d / 30));
    else if (fall) k = 1 - (1 - fall[2]) * Math.min(1, Math.max(0, (d - fall[0]) / (fall[1] - fall[0])));
    cap = dmg * pellets * k * (msg.head ? HEAD_MULT : 1);
    rate = interval;
  }
  // atış hızı: atan-hedef çifti başına (bir pompalı atışı birden çok hedefe değebilir)
  const key = from.id + ":" + to.id;
  const next = Math.max(match.fire.get(key) || 0, now);
  if (next - now > RATE_SLACK_MS) return 0;
  match.fire.set(key, next + rate * 900);
  return cap;
}

// Ekonomi. Sıra index.html'deki weapons dizisiyle, fiyatlar BALANCE ile aynı tutulmalı (13 = bıçak)
const PRICES = [2900, 1800, 0, 800, 1800, 4700, 500, 1200, 2300, 2500, 2000, 3000, 4500, null, 500];
const SIDES = new Set([2, 3, 6, 14]);
const WIN_REWARD = 3000, LOSS_REWARD = 1900, MONEY_CAP = 9000;
const isGun = (w) => Number.isInteger(w) && PRICES[w] != null;
const slotOf = (w) => (SIDES.has(w) ? "sidearm" : "primary");
// own: eldekiler, base: tur başındakiler, paid: bu turda ödenen (satınca geri döner)
// Zırh/bomba harcaması tutulmaz: sunucudaki para yalnızca üst sınırdır, dürüst oyuncu reddedilmez
const newEco = (money) => ({ money, own: { primary: null, sidearm: 2 }, base: { primary: null, sidearm: 2 }, paid: { primary: 0, sidearm: 0 } });
const ecoOf = (room, p) => (p.eco ||= newEco(room.settings.money));
const owns = (p, w) => isGun(w) && p.eco?.own[slotOf(w)] === w;
// satın alma dışı el değiştirme (yerden alma, hediye, bırakma)
function setGun(eco, slot, w) {
  eco.own[slot] = eco.base[slot] = w;
  eco.paid[slot] = 0;
}

// Hız sınırları: [saniyede yenilenen hak, en fazla birikim]. Birikim, ağda yığılan paketlere pay bırakır
const LIMITS = {
  all: [1200, 2400], // bağlantı başına her mesaj (10'a 10 botlu odanın kurucusu rahat sığar)
  state: [30, 60], // oyuncu/bot başına; istemci 20 Hz gönderir
  shot: [25, 40], // oyuncu/bot başına; en hızlı silah saniyede ~15 atar
  nade: [2, 4], // oyuncu/bot başına
  chat: [1, 5],
  req: [3, 10],
  settings: [5, 20],
  team: [2, 6],
  list_rooms: [2, 6],
  set_name: [0.5, 8], // IP başına
  create: [0.1, 3], // IP başına: art arda 3, sonra 10 sn'de 1
  join: [1, 10], // IP başına: oda kodu denemeyi de yavaşlatır
};
const PER_ACTOR = new Set(["state", "shot", "nade"]); // kurucu botlar adına da gönderir
const MAX_ROOMS = 200;
const ipRates = new Map(); // ip -> Map(tür -> kova); yeniden bağlanmak sınırı sıfırlamasın

function allow(buckets, type) {
  const [rate, burst] = LIMITS[type];
  const now = Date.now();
  let b = buckets.get(type);
  if (!b) buckets.set(type, (b = { left: burst, at: now }));
  b.left = Math.min(burst, b.left + ((now - b.at) / 1000) * rate);
  b.at = now;
  if (b.left < 1) return false;
  b.left--;
  return true;
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcast(room, msg, except) {
  for (const p of room.players.values()) if (p.ws !== except) send(p.ws, msg);
}

function clampInt(v, min, max, fallback) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function cleanText(v, max) {
  return String(v || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

// Aynı görünen isimler aynı sayılır: büyük/küçük harf, I/İ/ı/i, fazladan boşluk ve görünmez karakter farkı yok
const nameKey = (name) => name.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("tr").replace(/ı/g, "i");

const members = (room, team) => [...room.players.values()].filter((p) => p.team === team);
const humans = (room) => [...room.players.values()].filter((p) => !p.bot);

function newCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}

// Yalnızca public odalar; doluluk gerçek oyuncu sayısıdır (botlar yerini oyunculara bırakır)
function roomList() {
  return [...rooms.values()]
    .filter((r) => r.public)
    .map((r) => ({ code: r.code, map: r.settings.map, mode: r.settings.mode, count: humans(r).length, max: r.settings.mode * 2, playing: !!r.match }));
}

const sendRooms = (ws) => send(ws, { t: "rooms", rooms: roomList() });

// Arka arkaya gelen değişiklikleri tek mesajda toplar; yalnızca odada olmayanlara gider
let listTimer = null;
function publishRooms() {
  if (listTimer) return;
  listTimer = setTimeout(() => {
    listTimer = null;
    for (const ws of wss.clients) if (!ws.room) sendRooms(ws);
  }, 100);
}

// Botlar açıksa boş slotları doldurur, kapalıysa hepsini kaldırır
function fillBots(room) {
  const size = room.settings.mode;
  const match = room.match;
  const running = !!match && match.phase !== "over";
  // maç sürerken henüz oyuna girmemiş oyuncu botun yerini almaz
  const plays = (p) => p.bot || !running || p.entered;
  for (const team of [1, 2]) {
    let list = members(room, team).filter(plays);
    for (const bot of list.filter((p) => p.bot).reverse()) {
      if (room.settings.bots && list.length <= size) break;
      // tur ortasında hayattaki bot silinmez, yoksa biri katıldığı anda tur biterdi
      if (running && match.phase === "live" && match.alive.has(bot.id)) continue;
      room.players.delete(bot.id);
      list = list.filter((p) => p !== bot);
    }
    for (let n = list.length; room.settings.bots && n < size; n++) {
      const id = room.nextId++;
      room.players.set(id, { id, ws: null, bot: true, team, name: "Bot " + id });
    }
  }
}

// Bot listesi değiştiyse odadakilere de bildir
function refreshBots(room) {
  const before = [...room.players.keys()].join();
  fillBots(room);
  if ([...room.players.keys()].join() !== before) sendLobby(room);
}

function sendLobby(room) {
  broadcast(room, {
    t: "lobby",
    code: room.code,
    host: room.hostId,
    settings: room.settings,
    playing: !!room.match,
    over: room.match?.phase === "over",
    mid: room.matchSeq,
    public: room.public,
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, ready: p.bot || !!p.entered })),
  });
  publishRooms(); // katılma, ayrılma, ayar ve maç durumu değişiklikleri buradan geçer
}

function stopMatch(room) {
  if (!room.match) return;
  clearTimeout(room.match.timer);
  room.match = null;
  for (const p of room.players.values()) p.entered = false;
}

// Her maç yepyeni bir nesnedir: önceki maçtan hiçbir alan taşınmaz. Oda, takımlar ve ayarlar kalır.
function startMatch(room) {
  if ((room.match && room.match.phase !== "over") || !members(room, 1).length || !members(room, 2).length) return false;
  if (room.match) clearTimeout(room.match.timer);
  room.match = { id: ++room.matchSeq, phase: "wait", round: 0, score: { 1: 0, 2: 0 }, alive: new Set(), stats: {}, damage: new Map(), taken: new Map(), fire: new Map(), nades: new Map(), drops: new Map(), dropId: 0, requests: new Map(), gifts: [], buyEnds: 0, result: null, timer: null };
  for (const p of room.players.values()) {
    p.got = null;
    p.pos = null;
    p.eco = null;
    p.died = false;
  }
  // oyundaki oyuncular "entered" kalır; herkes içerideyse beklemeden başlar
  sendLobby(room);
  if (humans(room).every((p) => p.entered)) startBuyPhase(room, true);
  else room.match.timer = setTimeout(() => startBuyPhase(room, true), ENTER_TIMEOUT_MS);
  return true;
}

function matchResult(room, winner) {
  const m = room.match;
  const players = [...room.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, k: 0, d: 0, a: 0, h: 0, ...m.stats[p.id] }));
  // MVP kazanan takımdan: öldürme*2 + asist, eşitlikte az ölüm, sonra kafa vuruşu
  const points = (p) => p.k * 2 + p.a;
  const mvp = players.filter((p) => p.team === winner).sort((x, y) => points(y) - points(x) || x.d - y.d || y.h - x.h || x.id - y.id)[0] || null;
  return { winner, score: { ...m.score }, players, mvp };
}

const matchEndMessage = (room) => ({
  t: "match_end",
  mid: room.match.id,
  round: room.match.round,
  result: room.match.result,
  drops: [...room.match.drops.values()],
});

function buyMessage(room, fresh, duration) {
  const m = room.match;
  return {
    t: "buy_phase",
    mid: m.id,
    round: m.round,
    duration,
    fresh,
    settings: room.settings,
    score: m.score,
    alive: [...m.alive],
    stats: m.stats,
    drops: [...m.drops.values()],
  };
}

function startBuyPhase(room, fresh) {
  const match = room.match;
  if (!match || match.phase === "over") return;
  clearTimeout(match.timer);
  refreshBots(room);
  // bir takımda oynayacak kimse yoksa karşı takıma bedava tur yazılmasın: bekle
  if (![1, 2].every((team) => members(room, team).some((p) => p.bot || p.entered))) {
    match.phase = "wait";
    match.expired = true;
    broadcast(room, { t: "notice", text: "Rakip takımın oyuna girmesi bekleniyor…" });
    return;
  }
  match.damage.clear(); // asist kayıtları tur başına
  match.taken.clear();
  match.fire.clear();
  match.nades.clear();
  match.drops.clear();
  match.requests.clear(); // silah istekleri satın alma aşamasına özeldir
  match.gifts = [];
  for (const p of room.players.values()) {
    p.got = null;
    p.hp = room.settings.hp;
    const eco = ecoOf(room, p);
    if (p.died) Object.assign(eco, newEco(eco.money)); // ölen silahlarını kaybeder
    p.died = false;
    eco.base = { ...eco.own };
    eco.paid = { primary: 0, sidearm: 0 };
  }
  match.round++;
  match.phase = "buy";
  match.alive = new Set([...room.players.values()].filter((p) => p.bot || p.entered).map((p) => p.id));
  const duration = room.settings.buyTime;
  match.buyEnds = Date.now() + duration * 1000;
  broadcast(room, buyMessage(room, fresh, duration));
  match.timer = setTimeout(() => startRound(room), duration * 1000);
}

function startRound(room) {
  const match = room.match;
  if (!match) return;
  match.phase = "live";
  const time = roundTimeMs(room.settings.mode);
  match.liveEnds = Date.now() + time;
  match.timer = setTimeout(() => timeUp(room, match), time);
  broadcast(room, { t: "round_start", round: match.round, score: match.score, duration: time / 1000 });
  checkWipe(room);
}

function checkWipe(room) {
  const match = room.match;
  if (!match || match.phase !== "live") return; // aynı tur iki kez sayılmasın
  const up = (team) => members(room, team).some((p) => match.alive.has(p.id));
  const one = up(1);
  const two = up(2);
  if (one && two) return;
  finishRound(room, one ? 1 : 2);
}

// Süre doldu: hayatta kalanı çok olan takım, eşitse toplam canı yüksek olan; o da eşitse berabere
function timeUp(room, match) {
  if (room.match !== match || match.phase !== "live") return;
  const up = (team) => members(room, team).filter((p) => match.alive.has(p.id));
  const hp = (list) => list.reduce((sum, p) => sum + (p.hp ?? room.settings.hp), 0);
  const one = up(1);
  const two = up(2);
  const diff = one.length - two.length || Math.round(hp(one) - hp(two));
  finishRound(room, diff > 0 ? 1 : diff < 0 ? 2 : 0);
}

// winner 0 = berabere, skor değişmez
function finishRound(room, winner) {
  const match = room.match;
  if (winner) match.score[winner]++;
  for (const p of room.players.values()) {
    const eco = ecoOf(room, p);
    eco.money = Math.min(MONEY_CAP, eco.money + (p.team === winner ? WIN_REWARD : LOSS_REWARD));
  }
  clearTimeout(match.timer);
  if (winner && match.score[winner] >= room.settings.limit) {
    // Kilit: zamanlayıcı kurulmaz, yeni maç yalnızca next_match ile başlar
    match.phase = "over";
    match.result = matchResult(room, winner);
    broadcast(room, matchEndMessage(room));
    publishRooms();
    return;
  }
  match.phase = "end";
  broadcast(room, { t: "round_end", winner, round: match.round, score: match.score });
  match.timer = setTimeout(() => startBuyPhase(room, false), ROUND_END_MS);
}

function leave(ws) {
  const room = rooms.get(ws.room);
  ws.room = null;
  if (!room) return;
  room.players.delete(ws.id);
  const rest = humans(room);
  if (!rest.length) {
    stopMatch(room);
    rooms.delete(room.code);
    publishRooms();
    return;
  }
  if (room.hostId === ws.id) {
    room.hostId = rest[0].id;
    // yeni kurucu rakip botların ekonomisini hiç görmedi: devralabilmesi için gönder
    const bots = [...room.players.values()].filter((p) => p.bot && p.eco_state).map((p) => ({ id: p.id, eco: p.eco_state }));
    if (bots.length) send(rest[0].ws, { t: "bot_eco", bots });
  }
  fillBots(room);
  // maç bittiyse sonuç ekranı korunur; eksik takım sonraki maçı başlatırken denetlenir
  if (room.match && room.match.phase !== "over" && (!members(room, 1).length || !members(room, 2).length)) {
    stopMatch(room);
    fillBots(room);
    broadcast(room, { t: "abort" });
  }
  sendLobby(room);
  if (room.match && room.match.phase === "wait" && rest.every((p) => p.entered)) startBuyPhase(room, room.match.round === 0);
  else checkWipe(room);
}

// Tur ortasında gelene aşamayı ve hayattakileri bildirir (izleyici modu ve bot devri için)
function sendPhase(room, ws) {
  const match = room.match;
  if (!["buy", "live", "end"].includes(match?.phase)) return;
  send(ws, { t: "phase", phase: match.phase, alive: [...match.alive], stats: match.stats });
}

function addHuman(room, ws, name) {
  const size = room.settings.mode;
  const count = (team) => members(room, team).filter((p) => !p.bot).length;
  const team = count(1) <= count(2) ? 1 : 2;
  if (count(team) >= size) return send(ws, { t: "error", text: "Oda dolu." });
  // eski sayfa bu haritayı çizemez: farklı geometride oynamasın
  if (!ws.maps.includes(room.settings.map)) return send(ws, { t: "error", text: "Bu odanın haritası için sayfayı yenile." });
  const id = room.nextId++;
  room.players.set(id, { id, ws, name, team, bot: false, entered: false });
  ws.room = room.code;
  ws.id = id;
  if (!room.hostId) room.hostId = id;
  fillBots(room);
  send(ws, { t: "joined", id });
  sendLobby(room);
  if (room.match?.phase === "over") send(ws, matchEndMessage(room));
  sendPhase(room, ws); // oyuna girmeden kuruculuk geçebilir
  checkWipe(room); // yerine girilen bot takımın son hayattakisi olabilir
}

function applySettings(room, s) {
  const old = room.settings;
  const mode = MODES.includes(Number(s.mode)) ? Number(s.mode) : old.mode;
  const fits = [1, 2].every((team) => members(room, team).filter((p) => !p.bot).length <= mode);
  // harita ancak odadaki herkes destekliyorsa değişir
  const mapOk = MAPS.includes(s.map) && humans(room).every((p) => p.ws.maps.includes(s.map));
  room.settings = {
    map: mapOk ? s.map : old.map,
    mode: fits ? mode : old.mode,
    limit: clampInt(s.limit, 1, 50, old.limit),
    money: clampInt(s.money, 0, 9000, old.money),
    buyTime: clampInt(s.buyTime, 3, 60, old.buyTime),
    hp: clampInt(s.hp, 1, 500, old.hp),
    ff: !!s.ff,
    barrier: !!s.barrier,
    bots: !!s.bots,
    diff: DIFFS.includes(s.diff) ? s.diff : old.diff,
  };
  fillBots(room);
  sendLobby(room);
}

// Yerdeki silahların tek doğru kaynağı sunucudur
function cleanGun(g, map) {
  const half = MAP_HALF[map] || 32;
  if (!g || !Number.isInteger(g.w) || g.w < 0 || g.w > 63 || ![g.x, g.y, g.z].every(Number.isFinite)) return null;
  const limit = (v, min, max) => Math.min(max, Math.max(min, v));
  return { w: g.w, mag: clampInt(g.mag, 0, 999, 0), res: clampInt(g.res, 0, 999, 0), x: limit(g.x, -half, half), y: limit(g.y, 0, 30), z: limit(g.z, -half, half) };
}

function addDrop(match, gun) {
  const d = { ...gun, id: ++match.dropId };
  match.drops.set(d.id, d);
  if (match.drops.size > 64) match.drops.delete(match.drops.keys().next().value);
  return d;
}

const canCarry = (match, p) => !!match && match.phase !== "wait" && match.alive.has(p.id);
const near = (p, g) => !p.pos || Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 4;
// Kule güvertesindeki (y=3.6) silah aşağıdan, yerdeki silah yukarıdan alınamaz; pay ağ gecikmesi için
const sameLevel = (p, g) => !Number.isFinite(p.pos?.y) || Math.abs(p.pos.y - g.y) < 2.5;
// Konumu uymayan silah yok edilmez, oyuncunun bilinen konumuna bırakılır
const placed = (p, g) => (near(p, g) ? g : { ...g, x: p.pos.x, z: p.pos.z });

function dropOnDeath(room, who, msg) {
  let guns = (Array.isArray(msg.guns) ? msg.guns.slice(0, 1) : []).map((g) => cleanGun(g, room.settings.map)).filter((g) => g && owns(who, g.w));
  // ölen oyuncu son aldığı silahın onayını henüz görmediyse envanteri eskidir
  if (who.got && msg.seq !== who.got.seq) {
    // yeni alınan ana silahsa o düşer; tabancaysa yalnızca eldeki tek silah eski tabancaysa (ya da hiç yoksa)
    if (!who.got.side || !guns.length || guns[0].w === who.got.out) guns = [cleanGun(who.got.gun, room.settings.map)];
  }
  who.got = null;
  for (const g of guns) broadcast(room, { t: "dropped", d: addDrop(room.match, g), by: who.id });
}

// takım içi mesaj; bot kararlarını kurucu verdiği için o da alır
function toTeam(room, team, msg) {
  for (const p of room.players.values()) if (p.team === team || p.id === room.hostId) send(p.ws, msg);
}

// hediye silahın kaydını çıkarır (satıldı ya da yere düştü); yoksa undefined
function takeGift(match, to, w, from) {
  const i = match.gifts.findIndex((g) => g.to === to && g.w === w && (from === undefined || g.from === from));
  return i < 0 ? undefined : match.gifts.splice(i, 1)[0];
}

// id yoksa gönderenin kendisi; varsa gönderenin kendi id'si ya da (kurucu için) bir bot olmalı.
// Aksi halde null: silinmiş botun gecikmiş mesajı gönderene yazılmasın
function actor(room, ws, id) {
  const p = room.players.get(id === undefined ? ws.id : id);
  return p && (p.id === ws.id || (p.bot && ws.id === room.hostId)) ? p : null;
}

const handlers = {
  team(room, me, msg) {
    const team = msg.team === 2 ? 2 : 1;
    if ((room.match && room.match.phase !== "over") || me.team === team) return; // maç bitince takım dengelenebilir
    if (members(room, team).filter((p) => !p.bot).length >= room.settings.mode) return;
    me.team = team;
    fillBots(room);
    sendLobby(room);
  },
  settings(room, me, msg) {
    // maç bittikten sonra da (sonraki maç ekranı) kurucu ayar değiştirebilir
    const open = !room.match || room.match.phase === "over";
    if (me.id === room.hostId && open && msg.settings) applySettings(room, msg.settings);
  },
  start(room, me) {
    if (me.id === room.hostId && !room.match && !startMatch(room)) {
      send(me.ws, { t: "notice", text: "İki takımda da en az bir oyuncu veya bot olmalı." });
    }
  },
  next_match(room, me, msg) {
    // mid eşleşmesi çift tıklamayı ve gecikmiş isteği eler
    if (me.id !== room.hostId || room.match?.phase !== "over" || msg.mid !== room.match.id) return;
    if (!startMatch(room)) send(me.ws, { t: "notice", text: "İki takımda da en az bir oyuncu veya bot olmalı." });
  },
  enter(room, me) {
    const match = room.match;
    if (!match || me.entered) return;
    me.entered = true;
    if (match.phase === "over") {
      send(me.ws, matchEndMessage(room));
    } else if (match.phase === "wait") {
      sendLobby(room); // bekleme ekranındaki hazır listesi güncellensin
      if (match.expired || humans(room).every((p) => p.entered)) startBuyPhase(room, match.round === 0);
    } else if (match.phase === "buy") {
      match.alive.add(me.id);
      refreshBots(room);
      send(me.ws, buyMessage(room, true, Math.max(1, (match.buyEnds - Date.now()) / 1000)));
    } else {
      const left = match.phase === "live" ? Math.max(0, (match.liveEnds - Date.now()) / 1000) : 0;
      sendPhase(room, me.ws); // istemci girerken durumunu sıfırlar, yeniden gönder
      send(me.ws, { t: "drops", drops: [...match.drops.values()], round: match.round, score: match.score, left });
    }
  },
  chat(room, me, msg) {
    const text = cleanText(msg.text, 80);
    if (text) broadcast(room, { t: "chat", name: me.name, team: me.team, text });
  },
  state(room, me, msg, ws) {
    const who = actor(room, ws, msg.id);
    if (!who) return;
    if (msg.t === "state") {
      // kaba sınır kontrolü: bozuk paket atılır, aşırı değerler sıkıştırılır
      if (![msg.x, msg.y, msg.z, msg.hp].every(Number.isFinite)) return;
      const match = room.match;
      const half = MAP_HALF[room.settings.map] || 32;
      const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
      // sunucunun ölü saydığı oyuncu başkalarına canlı görünemez
      const dead = match && (match.phase === "live" || match.phase === "end") && !match.alive.has(who.id);
      msg = { ...msg, x: clamp(msg.x, -half, half), y: clamp(msg.y, -100, 40), z: clamp(msg.z, -half, half), hp: dead ? 0 : clamp(msg.hp, 0, room.settings.hp) };
      who.pos = { x: msg.x, y: msg.y, z: msg.z };
      if (match?.phase === "live") who.hp = msg.hp;
      if (who.bot && msg.eco) {
        who.eco_state = msg.eco; // botun para ve envanteri (kuruculuk devri için)
        msg.ar = Number(msg.eco.armor) || 0; // rakip eco'yu görmez; hasar tahmini için yalnızca zırh
      }
      // para, yedek mermi ve bombalar yalnızca takım arkadaşlarına gider
      const full = { ...msg, id: who.id };
      const { eco, res, nd, ns, ...open } = full;
      for (const p of room.players.values()) if (p.ws !== ws) send(p.ws, p.team === who.team ? full : open);
      return;
    }
    broadcast(room, { ...msg, id: who.id }, ws);
  },
  shot(room, me, msg, ws) {
    // Ölüler (izleyiciler) ateş edemez
    const match = room.match;
    const who = actor(room, ws, msg.id);
    if (!who || (match && match.phase === "live" && !match.alive.has(who.id))) return;
    handlers.state(room, me, msg, ws);
  },
  // işaret yalnızca takıma gider; ped mesajı yalnızca ses içindir
  ping(room, me, msg) {
    const { k, x, y, z } = msg, now = Date.now();
    if (!Number.isInteger(k) || k < 0 || k > 4 || ![x, y, z].every(Number.isFinite) || now - (me.pingAt || 0) < 600) return;
    me.pingAt = now;
    for (const p of room.players.values()) if (p !== me && p.team === me.team) send(p.ws, { t: "ping", from: me.id, k, x, y, z });
  },
  pad(room, me, msg) {
    if (msg.i !== 0 && msg.i !== 1) return;
    for (const p of room.players.values()) if (p !== me) send(p.ws, { t: "pad", i: msg.i });
  },
  nade(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    // yalnızca hasar verebilecek el bombaları kaydedilir; turda en fazla 2
    if (who && msg.k === "he" && match.alive.has(who.id) && (match.phase === "live" || (match.phase === "buy" && match.buyEnds - Date.now() < 3000))) {
      const list = match.nades.get(who.id) || [];
      if (list.length < 2) match.nades.set(who.id, [...list, { at: Date.now(), hit: new Set() }]);
    }
    handlers.shot(room, me, msg, ws);
  },
  hit(room, me, msg, ws) {
    const match = room.match;
    if (!match || match.phase !== "live") return;
    const from = actor(room, ws, msg.from);
    const to = room.players.get(msg.to);
    let dmg = Number(msg.dmg);
    // atıldıktan sonra sahibi ölse de el bombası hasar verir
    const thrown = msg.name === NADE_NAME;
    if (!from || !to || !match.alive.has(to.id) || (!match.alive.has(from.id) && !thrown) || !Number.isFinite(dmg)) return;
    if (to !== from && to.team === from.team && !room.settings.ff) return;
    dmg = Math.min(dmg, maxDamage(match, from, to, msg));
    if (!(dmg > 0)) return;
    if (to.team !== from.team) {
      if (!match.damage.has(to.id)) match.damage.set(to.id, new Set());
      match.damage.get(to.id).add(from.id);
    }
    const owner = to.bot ? room.players.get(room.hostId) : to;
    send(owner.ws, {
      t: "hit",
      from: from.id,
      to: to.id,
      dmg,
      head: !!msg.head,
      name: cleanText(msg.name, 30),
    });
    // Güvenlik ağı: zırh dahil ölmesi gerekenin iki katı ham hasar alan hâlâ "die" göndermediyse öldür
    const total = (match.taken.get(to.id) || 0) + dmg;
    match.taken.set(to.id, total);
    const limit = 2 * (room.settings.hp + MAX_ARMOR);
    // yalnızca sınırın ilk aşıldığı isabette tek zamanlayıcı kurulur
    if (total < limit || total - dmg >= limit) return;
    const round = match.round;
    setTimeout(() => {
      // tur/maç değiştiyse, oyuncu öldüyse ya da çıktıysa dokunma
      if (room.match !== match || match.round !== round || match.phase !== "live") return;
      if (room.players.get(to.id) !== to || !match.alive.has(to.id)) return;
      kill(room, to, { by: from.id, name: cleanText(msg.name, 30), head: !!msg.head });
    }, DIE_GRACE_MS);
  },
  drop(room, me, msg) {
    const gun = cleanGun(msg.gun, room.settings.map);
    if (!canCarry(room.match, me) || !gun || !owns(me, gun.w)) return send(me.ws, { t: "drop_fail" });
    setGun(me.eco, slotOf(gun.w), null);
    takeGift(room.match, me.id, gun.w); // yere düşen hediye artık satılamaz
    broadcast(room, { t: "dropped", d: addDrop(room.match, placed(me, gun)), by: me.id });
  },
  // İlk gelen istek silahı alır; alma ve eldekini bırakma tek adımda yapılır
  pickup(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    // bot bu arada odadan çıktıysa silah kurucuya yazılmasın
    if (!who) return;
    const d = match && match.drops.get(msg.drop);
    if (!d || !canCarry(match, who) || !near(who, d) || !sameLevel(who, d)) return send(ws, { t: "pickup_fail", ...(who.bot && { id: who.id, drop: msg.drop }) });
    match.drops.delete(d.id);
    let gun = cleanGun(msg.swap, room.settings.map);
    if (gun && !owns(who, gun.w)) gun = null; // sahip olmadığı silahı yere bırakamaz
    if (isGun(d.w)) {
      if (gun) setGun(ecoOf(room, who), slotOf(gun.w), null);
      setGun(ecoOf(room, who), slotOf(d.w), d.w);
    }
    const swap = gun ? addDrop(match, placed(who, gun)) : null;
    if (swap) takeGift(match, who.id, swap.w);
    who.got = { seq: (who.got ? who.got.seq : 0) + 1, gun: d, out: swap ? swap.w : null, side: !!msg.side };
    broadcast(room, { t: "picked", d, swap, by: who.id, seq: who.got.seq });
  },
  req(room, me, msg) {
    const match = room.match;
    if (!match || match.phase !== "buy" || !match.alive.has(me.id) || !Number.isInteger(msg.w) || msg.w > 63) return;
    if (msg.w < 0) match.requests.delete(me.id);
    else match.requests.set(me.id, msg.w);
    toTeam(room, me.team, { t: "req", id: me.id, w: msg.w });
  },
  // İlk veren alır: istek silinir, sonraki verenlerin parası gitmez
  gift(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    if (!who) return;
    const to = room.players.get(msg.to);
    if (!match || match.phase !== "buy" || !match.alive.has(who.id) || !to || to === who || to.team !== who.team || match.requests.get(to.id) !== msg.w || !isGun(msg.w) || ecoOf(room, who).money < PRICES[msg.w]) {
      return send(ws, { t: "gift_fail", ...(who.bot && { id: who.id }) });
    }
    match.requests.delete(to.id);
    who.eco.money -= PRICES[msg.w];
    const eco = ecoOf(room, to), slot = slotOf(msg.w);
    eco.money += eco.paid[slot]; // yerini aldığı, bu turda satın alınan silah iade edilir
    eco.paid[slot] = 0;
    eco.own[slot] = msg.w; // base korunur: hediyeyi satınca eski silaha dönülür
    match.gifts.push({ from: who.id, to: to.id, w: msg.w });
    toTeam(room, who.team, { t: "gift", from: who.id, to: to.id, w: msg.w, seq: (match.invSeq = Math.max((match.invSeq || 0) + 1, Date.now())) });
  },
  // hediye silah satıldı: parası alan kişiye döner
  refund(room, me, msg) {
    const match = room.match;
    if (!match || match.phase !== "buy" || !takeGift(match, me.id, msg.w, msg.to)) return;
    const giver = room.players.get(msg.to);
    if (giver) ecoOf(room, giver).money += PRICES[msg.w];
    toTeam(room, me.team, { t: "refund", from: msg.to, by: me.id, w: msg.w, seq: (match.invSeq = Math.max((match.invSeq || 0) + 1, Date.now())) });
  },
  // istemci satın alma/satıştan sonra iki yuvasını bildirir; parası yetmeyen değişiklik yazılmaz
  loadout(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    const buying = match && (match.phase === "buy" || (match.phase === "live" && Date.now() - match.buyEnds < 1000));
    if (!who || !buying || !match.alive.has(who.id)) return;
    const eco = ecoOf(room, who);
    for (const slot of ["primary", "sidearm"]) {
      const w = msg[slot];
      if (w === eco.own[slot] || (w !== null && !(isGun(w) && slotOf(w) === slot))) continue;
      const cost = w === null || w === eco.base[slot] ? 0 : PRICES[w];
      const money = eco.money + eco.paid[slot] - cost;
      if (money < 0) continue;
      eco.money = money;
      eco.paid[slot] = cost;
      eco.own[slot] = w;
    }
  },
  die(room, me, msg, ws) {
    const match = room.match;
    if (!match || (match.phase !== "live" && match.phase !== "end")) return;
    const who = actor(room, ws, msg.id);
    if (who) kill(room, who, msg);
  },
};

// Ölümü işler; aynı oyuncu için ikinci çağrı yok sayılır
function kill(room, who, msg) {
  const match = room.match;
  if (!match.alive.delete(who.id)) return;
  who.died = true;
  dropOnDeath(room, who, msg);
  if (match.phase !== "live") return; // tur bittikten sonra ulaşan ölüm: skor değişmez, silah yine düşer
  const killer = room.players.get(msg.by) || who;
  const stat = (id) => (match.stats[id] ||= { k: 0, d: 0, a: 0, h: 0 });
  stat(who.id).d++;
  if (killer.team !== who.team) {
    stat(killer.id).k++;
    if (msg.head) stat(killer.id).h++;
  }
  for (const id of match.damage.get(who.id) || []) {
    const helper = room.players.get(id);
    if (helper && id !== killer.id && helper.team !== who.team) stat(id).a++;
  }
  broadcast(room, { t: "kill", stats: match.stats, id: who.id, by: killer.id, name: cleanText(msg.name, 30), head: !!msg.head });
  checkWipe(room);
}

wss.on("connection", (ws, req) => {
  ws.alive = true;
  ws.rates = new Map();
  // Render gibi vekil arkasında gerçek adres bu başlıktadır
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress;
  const allowIp = (type) => {
    if (!ipRates.has(ip)) ipRates.set(ip, new Map());
    return allow(ipRates.get(ip), type);
  };
  ws.on("pong", () => { ws.alive = true; });
  // dinleyici olmazsa büyük/bozuk bir paket tüm sunucuyu düşürür
  ws.on("error", (err) => console.warn("Bağlantı hatası:", err.message));
  const onMessage = (raw) => {
    if (!allow(ws.rates, "all")) return; // bozuk paketler de sayılır
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== "object") return;

    if (msg.t === "list_rooms") {
      if (allow(ws.rates, "list_rooms")) sendRooms(ws);
      return;
    }

    if (msg.t === "set_name") {
      const name = cleanText(msg.name, 16);
      const fail = (text) => send(ws, { t: "error", code: "name", text });
      if (!name) return fail("İsim zorunlu.");
      if (!allowIp("set_name")) return fail("Çok hızlı deneme yapıldı, biraz bekle.");
      const key = nameKey(name);
      const mine = (other) => other === ws || (!!msg.token && other.token === msg.token);
      const owner = names.get(key);
      const inRoom = [...rooms.values()].some((r) => humans(r).some((p) => nameKey(p.name) === key && !mine(p.ws)));
      if (inRoom || (owner && !mine(owner))) return fail("Bu kullanıcı adı zaten alınmış.");
      if (names.get(ws.nameKey) === ws) names.delete(ws.nameKey); // eski adını bırak
      ws.nameKey = key;
      ws.token = randomUUID();
      names.set(key, ws);
      return send(ws, { t: "name_ok", name, token: ws.token });
    }

    if (msg.t === "create" || msg.t === "join") {
      const name = cleanText(msg.name, 16);
      if (!name) return send(ws, { t: "error", text: "İsim zorunlu." });
      if (!allowIp(msg.t)) return send(ws, { t: "error", text: "Çok hızlı deneme yapıldı, biraz bekle." });
      if (msg.t === "create" && rooms.size >= MAX_ROOMS) return send(ws, { t: "error", text: "Sunucu dolu, sonra tekrar dene." });
      const owner = names.get(nameKey(name));
      if (!owner || owner.token !== msg.token) return send(ws, { t: "error", code: "name", text: "Kullanıcı adını Onayla düğmesiyle yeniden onayla." });
      leave(ws);
      ws.token = msg.token;
      // harita listesi göndermeyen eski istemciler yalnızca ilk haritayı bilir
      ws.maps = Array.isArray(msg.maps) ? MAPS.filter((m) => msg.maps.includes(m)) : [MAPS[0]];
      let room;
      if (msg.t === "create") {
        const code = newCode();
        room = { code, public: msg.public !== false, hostId: 0, nextId: 1, settings: { ...DEFAULTS, map: ws.maps.includes(msg.map) ? msg.map : MAPS[0] }, players: new Map(), match: null, matchSeq: 0 };
        rooms.set(code, room);
      } else {
        room = rooms.get(String(msg.room || "").toUpperCase());
        if (!room) return send(ws, { t: "error", text: "Oda bulunamadı." });
      }
      try {
        addHuman(room, ws, name);
      } finally {
        // kurucu eklenemediyse (harita desteklenmiyor vb.) boş oda bellekte ve listede kalmasın
        if (!humans(room).length) rooms.delete(room.code);
      }
      return;
    }

    // Kapanış el sıkışması vekil arkasında saniyeler sürebilir: oda, "close" beklenmeden boşaltılır
    if (msg.t === "leave") return leave(ws);

    const room = rooms.get(ws.room);
    if (!room || !Object.hasOwn(handlers, msg.t)) return;
    if (IN_MATCH.has(msg.t)) {
      const match = room.match;
      // eski maçtan gecikmiş mesaj ya da kilitli maç
      if (!match || msg.mid !== match.id || (match.phase === "over" && msg.t !== "state")) {
        if (["drop", "pickup", "gift"].includes(msg.t)) send(ws, { t: msg.t + "_fail" });
        return;
      }
    }
    if (Object.hasOwn(LIMITS, msg.t)) {
      // kova doğrulanmış oyuncuya bağlıdır: uydurma id ile yeni kova açılamaz
      const owner = PER_ACTOR.has(msg.t) ? actor(room, ws, msg.id) : ws;
      if (!owner || !allow((owner.rates ||= new Map()), msg.t)) return;
    }
    handlers[msg.t](room, room.players.get(ws.id), msg, ws);
  };

  // tek bir bozuk mesaj tüm sunucuyu (ve bütün odaları) düşürmesin
  ws.on("message", (raw) => {
    try { onMessage(raw); } catch (err) { console.warn("Mesaj işlenemedi:", err.message); }
  });

  ws.on("close", () => {
    if (names.get(ws.nameKey) === ws) names.delete(ws.nameKey);
    leave(ws);
  });
});

// Sessizce kopan bağlantılar odada hayalet oyuncu bırakmasın
const heartbeat = setInterval(() => {
  // 30 sn boyunca sessiz kalan adresin kovaları zaten dolmuştur
  for (const [ip, buckets] of ipRates) {
    if ([...buckets.values()].every((b) => Date.now() - b.at > 30000)) ipRates.delete(ip);
  }
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 30000);
wss.on("close", () => clearInterval(heartbeat));

server.listen(PORT, () => console.log("Relay listening on", PORT));
