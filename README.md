# Procurement Tracker Dashboard

**English** | [العربية](README.ar.md)

A live dashboard that turns a SharePoint Excel sheet into a clear view of purchase orders, deliveries, payments and invoices. The team keeps working in Excel, and the dashboard updates by itself.

It is **read-only**: it never changes anything in the sheet.

## Features

- **Live data.** The server asks SharePoint every 3 seconds whether the sheet has a new version, downloads it only when it has, and open screens update without a refresh. If the connection drops, the last good copy stays on screen.
- **Key figures.** Total value, supplied value, remaining value, supply progress, and totals by currency with adjustable exchange rates.
- **Alerts.** Late deliveries, deliveries due within 5 days, and items that arrived without a complete invoice or delivery note.
- **Awaiting payment.** Unpaid items are kept apart from supplier delays, with the arrival date to expect if payment is made today.
- **Cancelled, on hold and deleted.** Shown in their own section and left out of every total, chart and alert.
- **Filters.** Search, category, system, supplier, currency and a flexible date range.
- **Charts and details.** Supply by system and supplier, order status, trend over time, and line-by-line details for each order.
- **Export.** Any table to CSV, plus a print view.
- **Works everywhere.** Phone, tablet and desktop, in dark and light themes, behind a login.

## Tech stack

| Part | Built with |
|---|---|
| Frontend | React 18, Vite 5, Recharts |
| Backend | Node.js built-in HTTP server |
| Excel reading | SheetJS |
| Database | None. The Excel sheet is the only source of data |

## Getting started

You need [Node.js](https://nodejs.org) 18 or newer.

1. Install the packages:

   ```bash
   npm install
   ```

2. Copy `secrets.example.json` to `secrets.local.json` and fill in the sheet link and the users. Set the sheet name in `config.json` (see [Configuration](#configuration)).

3. Add a user (see [Users and login](#users-and-login)).

4. Build and start:

   ```bash
   npm start
   ```

5. Open http://localhost:5050

For development with hot reload, run `npm run dev` and open http://localhost:5173.

## Configuration

Settings are in `config.json`. Some can also be set with an environment variable, which takes priority.

| Setting | Environment variable | Meaning |
|---|---|---|
| `localFile` | `SHEET_PATH` | Path to an `.xlsx` file on this machine. Leave `sourceUrl` empty when using it |
| `sheetName` | | Name of the worksheet that holds the data |
| `pollSeconds` | `POLL_SECONDS` | Seconds between checks of the link (default 3, at least 2) |
| `port` | `API_PORT` | Server port (default 5050) |
| `defaultCurrency` | | Currency to use when the sheet does not give one |
| `exchangeRates` | | Rates to SAR, the same for every user. A change here shows on open screens within seconds, no restart needed |
| `fillDownPO` | | Links lines without a PO number to the order above them |

The private values are kept apart, in `secrets.local.json`, which git ignores:

| Value | Environment variable | Meaning |
|---|---|---|
| `sourceUrl` | `SOURCE_URL` | SharePoint sharing link ("Anyone with the link") |
| `users` | | Who can sign in (see [Users and login](#users-and-login)) |

On a hosted server, `SECRETS_PATH` can point to the file in another place.

> **Never commit `secrets.local.json`.** Anyone who has the sharing link can open the sheet.

If the sheet cannot be read, or a column the figures need was removed or renamed, the dashboard keeps the last good copy, says so at the top of the page, and shows a button to upload an `.xlsx` copy (up to 25 MB).

The print button (or Ctrl+P) makes an A4 report with every row of the list that is open.

## Putting it online

The dashboard needs its Node server, which reads the sheet and checks passwords. Hosts that only serve files (Firebase Hosting, GitHub Pages) show the page but no data.

`render.yaml` sets it up on [Render](https://render.com): choose **New > Blueprint**, pick this repository, then add `secrets.local.json` under **Environment > Secret Files**. The free plan sleeps after 15 minutes without visitors and takes about a minute to wake; a paid plan stays on.

## Users and login

Users are listed under `users` in `secrets.local.json`. Passwords are stored as scrypt hashes, never as plain text.

1. Create a hash:

   ```bash
   npm run hash -- "your-password"
   ```

2. Add the user to the list:

   ```json
   { "username": "name@example.com", "name": "Display name", "hash": "paste-the-hash-here" }
   ```

3. Restart the server.

Sessions last 12 hours, or 30 days with "Keep me signed in". Restarting the server signs everyone out. Six wrong attempts within a minute lock the login for one minute.

## How the figures are calculated

Everything is worked out per line and then added up per order, because one order can hold delivered, unpaid and late items together.

| Figure | Rule |
|---|---|
| Order value | The PO total before VAT. If it is missing, the sum of the line totals. A total typed on several lines counts once |
| Supplied | The delivered share of each line's value. Quantities marked "In Transit" are not delivered yet. Discounts are spread over the lines |
| Remaining | Order value minus supplied |
| Late | Not delivered and past its ETA. Items awaiting payment are not late unless their ETA was typed by hand |
| Expected if paid today | Today plus the lead time in the sheet |
| Missing invoice or delivery note | Only for items that arrived, when the number or the date is missing |
| Closed orders | Counted as complete |

## Project structure

```text
├── config.json          Settings
├── secrets.example.json Template for secrets.local.json
├── server/
│   ├── index.js         HTTP server and API
│   ├── sharepoint.js    Downloads the shared sheet
│   ├── parse.js         Reads and cleans the Excel data
│   ├── auth.js          Login and sessions
│   └── secrets.js       Reads secrets.local.json (sheet link and users)
└── src/
    ├── App.jsx          Dashboard page
    ├── components/      Tables, charts, filters and login
    ├── hooks/           Live updates
    └── lib/             Calculations, dates and number formats
```

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Builds the frontend and starts the server |
| `npm run dev` | Starts development mode with hot reload |
| `npm run build` | Builds the frontend only |
| `npm run serve` | Starts the server without building |
| `npm run hash` | Creates a password hash |
