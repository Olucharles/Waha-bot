# WAHA — WhatsApp Automation Hub
## How to Connect Your WhatsApp (Step by Step)

---

### REQUIREMENTS
- A computer (Windows, Mac, or Linux)
- Node.js installed → Download from https://nodejs.org (choose LTS)
- Your phone with WhatsApp installed

---

### STEP 1 — Put all files in one folder
Create a folder called `waha-bot` and place these files inside it:
- `bot.js`
- `package.json`
- `dashboard.html`  ← this is your dashboard

---

### STEP 2 — Install dependencies
Open Terminal (Mac/Linux) or Command Prompt (Windows), navigate to your folder:

```
cd path/to/waha-bot
npm install
```

This downloads the required packages. It takes 1–2 minutes.

---

### STEP 3 — Run the bot server

```
node bot.js
```

You will see:
```
╔══════════════════════════════════════╗
║   WAHA — WhatsApp Automation Hub     ║
║   API running on http://localhost:3000 ║
╚══════════════════════════════════════╝

⏳ Starting WhatsApp Web client...
```

---

### STEP 4 — Open the dashboard
Open `dashboard.html` in your browser (just double-click it).

The dashboard will automatically detect that `bot.js` is running and show you a **real QR code**.

---

### STEP 5 — Scan the QR code
1. Open **WhatsApp** on your phone
2. Go to **Settings → Linked Devices**
3. Tap **Link a Device**
4. Point your camera at the QR code on screen

✅ **Done! Your WhatsApp is now connected and all automations are live.**

---

### KEEPING IT RUNNING
- Keep the terminal window with `node bot.js` open while you want automations to run
- To run it 24/7, you can deploy bot.js to a free server like Railway.app or Render.com

---

### TROUBLESHOOTING

| Problem | Solution |
|---|---|
| "bot.js is not running" warning | Run `node bot.js` in terminal first |
| QR code not showing | Wait 10–20 seconds for WhatsApp Web to start |
| QR expired | It refreshes automatically every 2 minutes |
| Connected but bot not replying | Check that your phone is connected to internet |
| `npm install` errors | Make sure Node.js is installed correctly |
