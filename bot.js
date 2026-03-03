// ============================================================
//  WAHA — WhatsApp Automation Hub
//  bot.js  ·  Real WhatsApp Connection Server
//  Run:  node bot.js
//  Then open dashboard.html in your browser
// ============================================================

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode                = require('qrcode-terminal');
const QRCode                = require('qrcode');           // npm package: qrcode
const cron                  = require('node-cron');
const fs                    = require('fs');
const http                  = require('http');

// ── Config ──────────────────────────────────────────────────
const PORT           = 3000;   // Dashboard polls http://localhost:3000
const CONTACTS_FILE  = 'contacts.json';
const SETTINGS_FILE  = 'settings.json';

// ── State ────────────────────────────────────────────────────
let currentQR        = null;   // base64 QR image sent to dashboard
let connectionStatus = 'disconnected'; // 'disconnected' | 'qr_ready' | 'connected'
let connectedInfo    = {};
let contacts         = loadJSON(CONTACTS_FILE, {});
let settings         = loadJSON(SETTINGS_FILE, defaultSettings());
let activityLog      = [];

function loadJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}
function defaultSettings() {
  return {
    autoSaveContacts: true,
    botEnabled: true,
    aiEnabled: false,
    welcomeMessage: '👋 Hi there! How can I help you today?',
    awayMessage: '😴 We\'re offline right now. We\'ll reply soon!',
    rules: [
      { keywords: ['hello','hi','hey'],            reply: '👋 Hi! How can I help you today?' },
      { keywords: ['price','cost','how much'],     reply: '💰 Our pricing starts at ₦5,000/month.' },
      { keywords: ['hours','open','available'],    reply: '🕐 We\'re open Mon–Fri, 9AM–6PM WAT.' },
      { keywords: ['order','delivery','track'],    reply: '📦 Share your order number and I\'ll look it up!' },
      { keywords: ['human','agent','speak'],       reply: '👤 Connecting you to a human agent now...' },
    ],
    schedules: []
  };
}

// ── Log helper ───────────────────────────────────────────────
function log(cat, msg, type = 'ok') {
  const entry = {
    type, cat,
    time: new Date().toTimeString().slice(0, 5),
    msg
  };
  activityLog.unshift(entry);
  if (activityLog.length > 200) activityLog.pop();
  console.log(`[${cat.toUpperCase()}] ${msg}`);
}

// ── WhatsApp Client ──────────────────────────────────────────
const client = new Client({
  authStrategy: new LocalAuth({ clientId: 'waha' }),
  puppeteer: {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  }
});

// QR received — convert to base64 image for dashboard
client.on('qr', async (qr) => {
  console.log('\n📱 QR Code received. Scan with WhatsApp or open dashboard.\n');
  qrcode.generate(qr, { small: true });
  try {
    currentQR = await QRCode.toDataURL(qr, {
      width: 300,
      margin: 2,
      color: { dark: '#0d1117', light: '#ffffff' }
    });
    connectionStatus = 'qr_ready';
    log('system', 'New QR code generated — waiting for scan');
  } catch (e) {
    console.error('QR generation error:', e);
  }
});

// Authenticated (scanned successfully)
client.on('authenticated', (session) => {
  connectionStatus = 'authenticated';
  currentQR = null;
  log('system', '✅ QR scanned — WhatsApp authenticated');
});

// Ready (fully connected)
client.on('ready', async () => {
  connectionStatus = 'connected';
  const info = client.info;
  connectedInfo = {
    phone: info.wid.user,
    name:  info.pushname || 'WhatsApp Account',
    platform: info.platform
  };
  log('system', `🎉 Connected as ${connectedInfo.name} (+${connectedInfo.phone})`);
  console.log(`\n✅ WhatsApp connected: ${connectedInfo.name} (+${connectedInfo.phone})\n`);

  // Reload schedules
  setupSchedules();
});

// Disconnected
client.on('disconnected', (reason) => {
  connectionStatus = 'disconnected';
  connectedInfo    = {};
  currentQR        = null;
  log('system', `⚠️ Disconnected: ${reason}`, 'warn');
});

// ── Auto-Save Contacts ────────────────────────────────────────
function saveContact(msg) {
  if (!settings.autoSaveContacts) return;
  const id = msg.from;
  if (id.endsWith('@g.us')) return; // skip groups
  if (!contacts[id]) {
    contacts[id] = {
      phone:        id.replace('@c.us', ''),
      savedAt:      new Date().toISOString(),
      messageCount: 0,
      tags:         ['auto-saved'],
      notes:        ''
    };
    log('contact', `Auto-saved new contact: +${contacts[id].phone}`);
  }
  contacts[id].messageCount++;
  contacts[id].lastSeen = new Date().toISOString();
  saveJSON(CONTACTS_FILE, contacts);
}

// ── Bot Auto-Reply ────────────────────────────────────────────
client.on('message', async (msg) => {
  // Always save contact first
  saveContact(msg);

  if (!settings.botEnabled) return;
  if (msg.fromMe) return;
  if (msg.from.endsWith('@g.us')) return; // skip groups (configurable)

  const body = msg.body.toLowerCase().trim();

  // Check rules
  for (const rule of settings.rules) {
    if (rule.keywords.some(kw => body.includes(kw))) {
      await sleep(1200); // human-like delay
      await msg.reply(rule.reply);
      log('bot', `Keyword matched → replied to +${msg.from.replace('@c.us', '')}`);
      return;
    }
  }

  // Fallback
  await sleep(1200);
  await msg.reply('🙏 Thanks for reaching out! Type *help* to see what I can do.');
  log('bot', `Fallback reply → +${msg.from.replace('@c.us', '')}`, 'warn');
});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Scheduled Messages ────────────────────────────────────────
function setupSchedules() {
  for (const sched of settings.schedules) {
    if (!sched.active) continue;
    try {
      cron.schedule(sched.cron, async () => {
        const chatId = sched.to.includes('@') ? sched.to : sched.to + '@c.us';
        const chat = await client.getChatById(chatId);
        await chat.sendMessage(sched.message);
        log('sched', `Scheduled message sent to ${sched.to}: "${sched.message.slice(0, 40)}..."`);
      });
    } catch (e) {
      console.error('Schedule error:', e.message);
    }
  }
}

// ── Local HTTP API (dashboard talks to this) ──────────────────
//
//  GET  /status      → { status, phone, name, qr (base64) }
//  GET  /contacts    → { contacts: [...] }
//  GET  /log         → { log: [...] }
//  GET  /settings    → { settings }
//  POST /settings    → save settings JSON body
//  POST /disconnect  → disconnect WhatsApp
//
const server = http.createServer(async (req, res) => {
  // CORS — allow dashboard (any local origin) to call this
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url = req.url.split('?')[0];

  // GET /status
  if (req.method === 'GET' && url === '/status') {
    res.end(JSON.stringify({
      status: connectionStatus,
      phone:  connectedInfo.phone  || null,
      name:   connectedInfo.name   || null,
      qr:     currentQR            || null
    }));
    return;
  }

  // GET /contacts
  if (req.method === 'GET' && url === '/contacts') {
    res.end(JSON.stringify({ contacts }));
    return;
  }

  // GET /log
  if (req.method === 'GET' && url === '/log') {
    res.end(JSON.stringify({ log: activityLog }));
    return;
  }

  // GET /settings
  if (req.method === 'GET' && url === '/settings') {
    res.end(JSON.stringify({ settings }));
    return;
  }

  // POST /settings
  if (req.method === 'POST' && url === '/settings') {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try {
        settings = { ...settings, ...JSON.parse(body) };
        saveJSON(SETTINGS_FILE, settings);
        res.end(JSON.stringify({ ok: true }));
        log('system', 'Settings updated from dashboard');
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // POST /disconnect
  if (req.method === 'POST' && url === '/disconnect') {
    await client.logout();
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════╗`);
  console.log(`║   WAHA — WhatsApp Automation Hub     ║`);
  console.log(`║   API running on http://localhost:${PORT} ║`);
  console.log(`╚══════════════════════════════════════╝\n`);
  console.log('⏳ Starting WhatsApp Web client...\n');
});

// ── Start WhatsApp ───────────────────────────────────────────
client.initialize();
