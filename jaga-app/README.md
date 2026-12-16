# JAGA V2 – Takaful healthcare companion (university prototype)

INS510 Introduction to Takaful · IID project · Theme 5 *Alternative Healthcare Solutions (Preventing Over-utilisation)*.

JAGA guides takaful participants to the right level of care, connects them to doctors by real video call, sends signed digital prescriptions to a pharmacy, and shows the takaful operator how the Tabarru' fund is used.

> **Prototype notice.** All people, accounts, ratings, fees and portfolio figures are fictional or simulated. JAGA is not a licensed medical provider, not a real takaful operator, and has **not** been certified by any Shariah authority. In an emergency, call **999**.

---

## 1. Setup

Requirements: **Node.js 18 or newer**. No `npm install` is needed (the server has zero dependencies).

```bash
cd jaga-app
node server.js
# open http://localhost:3000
```

Optional – real AI and a fixed signing secret:

```bash
cp .env.example .env     # then fill in the keys you have
node server.js
```

Use a different port with `PORT=4000 node server.js`. To reset all demo data, stop the server and delete `data/db.json`.

To test the video call on two devices on the same Wi-Fi, open `http://<your-computer-IP>:3000` on the second device. Browsers only allow the camera on `localhost` or HTTPS, so for a phone you need an HTTPS tunnel (for example `npx localtunnel --port 3000` or ngrok).

## 2. One login for every role

`/login` has a single form (email + password, show/hide password, remember me, forgot password, create account). The server looks up the account and sends the user to the workspace for **the role stored on that account**:

| Role | Workspace |
|---|---|
| Participant (patient) | `/app` |
| Doctor | `/doctor` |
| Pharmacy | `/pharmacy` |
| Takaful operator | `/operator` |

Security notes:
- Passwords are hashed with scrypt; sessions are random tokens in an **HttpOnly, SameSite=Lax** cookie.
- "Remember me" keeps the session for 7 days; without it the cookie ends when the browser closes (server session max 12 h).
- Every page and API call checks the role on the server. Changing the URL does not change your role, and the role is never guessed from the email text.
- Self sign-up always creates a participant account. Doctor, pharmacy and operator accounts are issued by JAGA (seeded).
- Login attempts are rate-limited. Passwords for new accounts need 8+ characters with letters and numbers.
- Forgot password: the prototype has **no email service**, so the reset link is printed in the server console. Resetting signs out all other sessions.

### Demo accounts (fictional)

The login page also has a demo-account selector; each button goes through the same `/api/login` flow.

| Role | Email | Password |
|---|---|---|
| Participant | `aiman@jaga.my` | `demo1234` |
| Participant | `siti@jaga.my` | `demo1234` |
| Doctor – GP | `nurul.huda@jagahealth.my` | `doctor123` |
| Doctor – GP | `arjun.menon@jagahealth.my` | `doctor123` |
| Doctor – Paediatrics | `lim.weiling@jagahealth.my` | `doctor123` |
| Doctor – Women's Health | `farah.zulkifli@jagahealth.my` | `doctor123` |
| Doctor – Dermatology | `haziq.rahman@jagahealth.my` | `doctor123` |
| Doctor – Mental Health | `priya.raman@jagahealth.my` | `doctor123` |
| Pharmacy (panel) | `serimutiara@jagahealth.my` | `pharmacy123` |
| Pharmacy (panel) | `damaibangi@jagahealth.my` | `pharmacy123` |
| Pharmacy (participating) | `apotekbestari@jagahealth.my` | `pharmacy123` |
| Takaful operator | `operations@jagahealth.my` | `operator123` |

The older IDs (`DR1001`, `PH2001`, `OP001`) still work in the same email box.

## 3. Demo script (the full loop)

Use two browser windows (or one normal + one private window).

1. **Participant** – sign in as `aiman@jaga.my`. Optional: *I'm not feeling well* → guided check → suggestion.
2. **Request** – *Consultations* → pick Dr. Nurul Huda → choose a time → *Send consultation request*. Status: **Waiting for doctor**.
3. **Doctor** – sign in as `nurul.huda@jagahealth.my`. *Requests* shows the request with reason and shared care check → **Accept** (or **Decline** with a message).
4. **Participant** – status becomes **Confirmed** (a notice appears within ~20 s, or press Refresh) → *Join video call*.
5. **Doctor** – *Today & upcoming* → *Start video call*. Both sides see and hear each other (camera on/off, mute, chat, end call, connection status, call timer).
6. **Doctor** – write notes and plan, add medicine → *Issue prescription* → *Complete consultation*.
7. **Participant** – *Pharmacy* shows the signed QR → choose a pharmacy and pickup time.
8. **Pharmacy** – sign in as `serimutiara@jagahealth.my` → scan the QR (camera or image) or type the code → **Valid · signature verified** → Verified → Preparing → Ready → Collected (ID check). The participant's status updates at each step.
9. **Operator** – sign in as `operations@jagahealth.my` → *Live prototype data* shows the completed consultation and collected prescription, next to the simulated portfolio dashboard.
10. **Sign out** – protected pages now redirect to `/login`, and APIs return 401.

## 4. What works fully vs. what needs credentials

**Works fully offline (no keys):**
- Unified login, sessions, remember me, password reset (console link), protected routes, role isolation.
- Request → accept/decline → confirmed appointment workflow with notifications.
- Real peer-to-peer **WebRTC** video and audio with server-sent-events signalling, using Google's public STUN server.
- Doctor notes, treatment plan, referral, MC (demo), allergy warnings, digital prescriptions.
- HMAC-signed prescription QR, pharmacy QR scanning (jsQR), verification, status flow, stock, history.
- Operator dashboard (simulated portfolio + live server records), CSV export.
- Rule-based **Offline AI** for the care navigator and assistant, with emergency red-flag bypass.

**Needs credentials or infrastructure:**
| Feature | What is needed |
|---|---|
| Generative AI assistant (Claude or Gemini) | `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` in `.env`. Without a key the app says it is in Offline AI mode – it never presents canned answers as real AI. |
| Video calls across strict networks (4G, corporate Wi-Fi) | A **TURN** server (e.g. coturn, or a hosted service such as Twilio/Daily). Only STUN is configured, so some networks cannot connect. |
| Camera on phones | HTTPS (tunnel or real domain). |
| Password reset by email | An email provider (SMTP / SendGrid). The prototype prints the link in the console. |
| Real wearable data | Native app integrations (Apple Health, Health Connect). The web app uses an honest simulation mode or manual entry. |
| Real pharmacy network, claims, coverage, payments | Contracts and APIs with providers and the takaful operator. All are simulated here. |

This prototype is **not production-ready**: the database is a JSON file, there is no audit logging, no TURN server, no email service and no clinical or Shariah governance review.

## 5. Design system (V2 "Soft Clinical Luxury")

- Light mode by default; optional calm dark mode (Theme button).
- Palette: Warm Ivory `#F7F6F2`, Soft Warm Grey `#F0F1EA`, Muted Sage `#A8BCA8`, Pale Mint `#DCEBE1`, Soft Botanical Green `#C5D7C3`, Forest Green `#405748`, Charcoal `#343A36`, Muted Grey `#858B83`, Border `#E6E5DE`, White, Muted Terracotta `#D9BBAA` (sparingly).
- Type: Manrope (headings, numbers, navigation), DM Sans (body, forms, tables), Instrument Serif (a few accents). Tabular numbers for figures. Fonts load from Google Fonts; system fonts are used offline.
- Icons: **Lucide** (ISC licence), inlined in `public/js/ui.js`.
- Charts: lightweight SVG charts in `ui.js` (bars, donut, sparklines, lines). The app is plain JavaScript with no build step, so React/Recharts was not added; the same chart types are drawn without the extra dependency.
- Reference repositories in the brief were studied for patterns only (appointment states, dashboard layout). Two are MIT-licensed; three have no licence, so no code was copied from any of them.

### Photography credits

Photos are royalty-free images from **Pexels** (Pexels licence) and **Unsplash** (Unsplash licence), loaded from their CDNs. Each photo is used once. The people shown are models, **not** the fictional doctors, pharmacists or participants named in JAGA. If a photo cannot load (offline or blocked), a sage placeholder with an icon is shown instead of a broken image. The full list is under *Photo credits* in the landing-page footer and in `PHOTOS` in `public/js/ui.js`.

## 6. Safety, privacy and honest labels

- Emergency warning signs skip booking and AI and show 999 straight away.
- The AI never diagnoses or prescribes; doctors keep clinical authority.
- Participants choose what each doctor can see (care check, wearable data, history).
- Simulated data is labelled wherever it appears. Modelled savings are not evidence of real savings.
- JAGA never penalises genuinely sick participants; operator "risk monitoring" flags are for service review only.

## 7. Project structure

```
server.js              Node server: auth, sessions, API, signalling, AI proxy, static files
data/db.json           JSON database (created on first run)
public/landing.html    Public landing page
public/login.html      Unified login / register / forgot password
public/reset.html      Set a new password
public/index.html      Participant app (built from build/index.tpl.html)
public/doctor.html     Doctor workspace
public/pharmacy.html   Pharmacy workspace
public/operator.html   Operator dashboard
public/css/style.css   Design system
public/js/             App modules (ui.js = helpers, icons, photos, charts)
public/vendor/         qrcode-generator (MIT), jsQR (Apache-2.0), Lucide licence
```
