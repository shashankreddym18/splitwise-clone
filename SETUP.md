# Splitwise Clone — Setup Guide

Your live URL will be: **https://shashankreddym18.github.io/splitwise-clone**

---

## Part 1 — Firebase Setup (5 minutes)

### Step 1: Create a Firebase project

1. Go to [https://console.firebase.google.com](https://console.firebase.google.com)
2. Click **"Add project"**
3. Name it something like `splitwise-clone`
4. Disable Google Analytics (not needed) → click **Create project**

### Step 2: Enable Realtime Database

> **Note:** Firebase updated their Console UI in 2025 — the "Build" button is gone.

1. In your Firebase project, look at the **left sidebar**
2. You'll see a list of product icons/names — scroll down until you see **"Realtime Database"**
   - If you don't see it, click **"All products"** at the very bottom of the sidebar, then find **"Realtime Database"** in the list and click the **☆ pin** icon to add it to your sidebar
3. Click **"Realtime Database"** → then click **"Create database"**
4. Choose a region — pick **`asia-south1 (Mumbai)`** for India or any region close to you
5. Select **"Start in test mode"** (allows read/write without auth — fine for personal use)
6. Click **"Create"** (or **"Enable"**)

### Step 3: Get your Firebase config

1. In Firebase Console, click the ⚙️ gear icon → **"Project settings"**
2. Scroll to **"Your apps"** → click **"</>  Web"** to add a web app
3. Register the app (name it anything, e.g. `splitwise-web`)
4. Copy the `firebaseConfig` object shown — it looks like:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "your-project.firebaseapp.com",
  databaseURL: "https://your-project-default-rtdb.firebaseio.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef..."
};
```

### Step 4: Update firebase-config.js

Open `firebase-config.js` and replace the placeholder values with your actual config:

```js
export const firebaseConfig = {
  apiKey:            "AIzaSy...",        // ← paste your values here
  authDomain:        "your-project.firebaseapp.com",
  databaseURL:       "https://your-project-default-rtdb.firebaseio.com",
  projectId:         "your-project",
  storageBucket:     "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123456789:web:abcdef..."
};
```

### Step 5: Set Realtime Database security rules (recommended)

In Firebase Console → Realtime Database → **Rules**, paste:

```json
{
  "rules": {
    "groups": {
      "$groupId": {
        ".read":  true,
        ".write": true
      }
    }
  }
}
```

Click **Publish**. (For production you'd want auth-based rules, but this works great for private groups.)

---

## Part 2 — GitHub Pages Hosting (5 minutes)

### Step 1: Create a GitHub repository

1. Go to [https://github.com/new](https://github.com/new)
2. Name it exactly: `splitwise-clone`
3. Set visibility to **Public** (required for free GitHub Pages)
4. Do NOT initialize with README (you already have files)
5. Click **Create repository**

### Step 2: Push your code

In this folder (`d:\Splitwise`), open a terminal and run:

```bash
git init
git add .
git commit -m "Initial commit: Splitwise clone"
git branch -M main
git remote add origin https://github.com/shashankreddym18/splitwise-clone.git
git push -u origin main
```

### Step 3: Enable GitHub Pages with Actions

1. Go to your repo on GitHub → **Settings** → **Pages**
2. Under **"Source"**, select **"GitHub Actions"**
3. The workflow file (`.github/workflows/deploy.yml`) is already included — it will auto-deploy on every push to `main`

### Step 4: Wait ~2 minutes and visit your site

**https://shashankreddym18.github.io/splitwise-clone**

---

## How to Share with Friends

1. Open the app and create a group
2. Click **"Copy"** next to the Group ID
3. Share the Group ID with friends
4. Friends open the app, click **"Join Group"**, paste the ID → they're in!

Everyone with the same Group ID sees real-time updates via Firebase.

---

## Features

- **Multi-user** — Real-time sync via Firebase. Everyone sees changes instantly.
- **Groups** — Create unlimited groups (roommates, trips, events)
- **Expenses** — Add expenses with equal or custom splits
- **Balances** — See who owes whom with debt simplification
- **Settlements** — Record payments (Cash, UPI, Bank Transfer, etc.)
- **Print** — Full expense report with balances and settlement history

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| White screen / "Firebase Not Configured" | Check `firebase-config.js` has real values, not placeholders |
| "Group not found" when joining | Make sure the Group ID is correct (it's case-sensitive) |
| Data not syncing in real-time | Check Firebase Realtime Database rules allow read/write |
| GitHub Pages shows 404 | Wait 2-3 minutes after first deploy; check Actions tab for errors |
| Print layout looks wrong | Use Chrome or Edge for best print results |
