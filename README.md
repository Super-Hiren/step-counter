# Stride: Step Counter PWA

React + Vite progressive web app that counts steps with your phone's accelerometer (DeviceMotion API). No GPS, no fake data. History is stored on the device (localStorage).

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173, also shown as a LAN address
```
Motion sensors need a **secure context**. `localhost` works on your computer, but a phone opening `http://192.168.x.x:5173` gets no sensor data. Test on the phone by deploying (below) or tunnelling with `npx localtunnel --port 5173`.

## Build
```bash
npm run build && npm run preview
```

## Tests
```bash
npm test
```

## Deploy (HTTPS)
- **Vercel:** push to GitHub, import the repo at vercel.com. Framework preset "Vite", defaults are correct.
- **Netlify:** import the repo. Build command `npm run build`, publish directory `dist`.
- Quick alternative: `npm run build`, then drag the `dist` folder onto app.netlify.com/drop.

## Install on Android (Chrome)
1. Open the deployed https:// address in Chrome.
2. Menu (three dots) > **Install app** (or **Add to Home screen**).
3. Launch it from the home screen. Tap **Start** on Home.
4. If no steps register: Chrome > Site settings > **Motion sensors** must be allowed.

The first visit must be online so the service worker can cache the app shell, scripts, styles, manifest, and icons. After it has installed, the app can load offline; step history and settings remain on the device.

## Limitations (please read)
- Counting works **only while the app is open and the screen is on**. Chrome stops motion events when the screen locks or the app goes to the background. While counting, the app asks Android to keep the screen awake, which uses battery.
- Phone placement changes accuracy (pocket, hand, bag). Adjust **Sensitivity** in Settings.
- Distance = steps x stride length. Calories are a rough estimate (about 0.57 kcal x kg x km).

## How detection works
`src/utils/stepDetector.js`: gravity removal (low-pass), smoothing, threshold peak detection with hysteresis, 300 ms debounce, and a four-peak cadence consistency check. It requires a fresh cadence after long sensor gaps and rejects isolated or irregular impacts. `npm test` runs synthetic-motion regression tests; check accuracy on a real phone as well.

## Daily streaks and achievements
The Home screen shows the current and best consecutive goal streaks, calculated from saved daily step totals and the current daily goal. Milestones unlock at 1, 7, 30, and 100 consecutive successful days. These are derived from existing step history, so they persist without changing the saved-data format.

## Weekly insights and monthly reports
History summarizes current-week and current-month progress with total steps, daily average, best day, and goal days. The weekly comparison uses the same elapsed weekdays from the previous week; charts continue to show recent daily, weekly, and monthly history.

## Smart reminders and notifications
Enable reminders in Settings and choose a daily time. The app can show one daily progress check-in and a notification when the step goal is reached. Notifications require browser permission. Reminder checks run only while the app is open or when it returns to the foreground; without a push service or backend, reminders cannot be scheduled while the app is fully closed.

## Structure
`src/components` UI pieces, `pages` Home/History/Settings, `hooks` sensor + settings state, `utils` detector and formatting, `services/storage.js` persistence, `public/` manifest, service worker, icons.

## Manual test checklist (real phone)
- Walk 50 steps with the app open: count should be within about 10%.
- Hold the phone still or shake it a few times: count should barely move.
- Refresh the page: today's total is kept. Pause/Start: no double counting.
- Change the phone date to tomorrow, reopen: a new day starts, yesterday stays in History.
- Airplane mode, reopen from the home screen: the app loads offline.
