# Dominique & Bryan — Wedding RSVP & Host Portal

- **Couple:** Dominique & Bryan
- **Date:** September 18, 2027
- **Time:** 5:00 PM – 8:00 PM
- **Venue:** Lola Café at S Maison
- **Theme:** Emerald Green & Champagne Beige
- **Seating:** No seat limit (unlimited party sizes)

## Running Locally (Full Shared Persistence)

```bash
npm start
```

- Guest RSVP Page: `http://localhost:3000/`
- Host Portal: `http://localhost:3000/host` (Default Passcode: `DB2027`, configurable via `HOST_PASSCODE`)

## GitHub Pages Hosting

The `public/` folder is automatically deployed to GitHub Pages via `.github/workflows/pages.yml`.

> **Note:** GitHub Pages serves static files only. When viewed on GitHub Pages without a backend server, RSVPs are stored in the visitor's browser (`localStorage`) for previewing. To collect and share RSVPs across all guests and devices, deploy `server.js` to a Node.js host (such as Render, Railway, or Fly.io).
