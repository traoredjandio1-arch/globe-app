/**
 * 🌍 Globe Interactif - Serveur Backend
 * Stack: Node.js + Express + Socket.io
 * Stockage: JSON en mémoire (simple, rapide, sans DB externe)
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// ─────────────────────────────────────────────
// ÉTAT GLOBAL (base de données en mémoire)
// ─────────────────────────────────────────────

/**
 * Structure des données :
 * participants = {
 *   socketId: {
 *     firstName: "Jean",
 *     lastName:  "Dupont",
 *     country:   "France",   // null si pas encore choisi
 *     countryCode: "FRA",    // code ISO alpha-3
 *   }
 * }
 */
let participants = {};

// ─────────────────────────────────────────────
// MIDDLEWARES
// ─────────────────────────────────────────────

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─────────────────────────────────────────────
// ROUTES HTTP (API REST)
// ─────────────────────────────────────────────

// Récupérer l'état actuel (polling fallback)
app.get('/api/state', (req, res) => {
  res.json(buildState());
});

// ─────────────────────────────────────────────
// WEBSOCKET (Socket.io)
// ─────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[+] Client connecté : ${socket.id}`);

  // ── Participant : s'enregistrer ──────────────
  socket.on('register', ({ firstName, lastName }) => {
    if (!firstName || !lastName) return;

    participants[socket.id] = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      country: null,
      countryCode: null,
      socketId: socket.id
    };

    console.log(`[REG] ${firstName} ${lastName} (${socket.id})`);
    broadcastState();
  });

  // ── Participant : sélectionner un pays ───────
  socket.on('selectCountry', ({ country, countryCode }) => {
    if (!participants[socket.id]) return;

    participants[socket.id].country = country;
    participants[socket.id].countryCode = countryCode;

    console.log(`[SEL] ${participants[socket.id].firstName} → ${country}`);
    broadcastState();
  });

  // ── Participant : effacer son choix ──────────
  socket.on('clearCountry', () => {
    if (!participants[socket.id]) return;
    participants[socket.id].country = null;
    participants[socket.id].countryCode = null;
    broadcastState();
  });

  // ── Présentateur : réinitialiser tout ────────
  socket.on('reset', () => {
    // Effacer tous les choix de pays
    Object.keys(participants).forEach(id => {
      participants[id].country = null;
      participants[id].countryCode = null;
    });
    console.log('[RESET] Toutes les sélections effacées');
    broadcastState();
  });

  // ── Déconnexion ──────────────────────────────
  socket.on('disconnect', () => {
    const p = participants[socket.id];
    if (p) {
      console.log(`[-] Déconnexion : ${p.firstName} ${p.lastName}`);
      delete participants[socket.id];
      broadcastState();
    }
  });
});

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/**
 * Construit l'état à envoyer aux clients :
 * - liste des participants
 * - map pays → participants (pour la carte)
 */
function buildState() {
  const list = Object.values(participants);

  // Agréger par pays
  const countryMap = {};
  list.forEach(p => {
    if (!p.country) return;
    if (!countryMap[p.countryCode]) {
      countryMap[p.countryCode] = {
        country: p.country,
        countryCode: p.countryCode,
        participants: []
      };
    }
    countryMap[p.countryCode].participants.push({
      firstName: p.firstName,
      lastName: p.lastName
    });
  });

  return {
    participants: list,
    countryMap,
    totalCount: list.length
  };
}

/**
 * Émet l'état courant à tous les clients connectés
 */
function broadcastState() {
  io.emit('stateUpdate', buildState());
}

// ─────────────────────────────────────────────
// DÉMARRAGE
// ─────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🌍 Globe Interactif démarré sur http://localhost:${PORT}`);
  console.log(`   Page participant  → http://localhost:${PORT}`);
  console.log(`   Page présentateur → http://localhost:${PORT} (bouton dédié)\n`);
});
