# My Desk

A personal organiser that runs as an installable web app: tasks and follow-ups (including repeating tasks), credit card bills (slots and payment methods), insurance premiums (grace periods), calendar, wishlist with price comparison, goals, daily checklist, reading tracker, quotes, investment portfolio, activities, password-protected notes, and My Book (job search: jobs as stage tracks, interview practice, study notes, CVs with Word and PDF export, assignments, recruiters).

**First time? Follow [SETUP.md](SETUP.md).**

## How it runs

- **Your own app (version 2.0+):** hosted on GitHub Pages, data in your own Supabase database (row-level security, only your account), live sync between devices, works offline, installable on iPhone, iPad and laptops, phone notifications via a Supabase Edge Function.
- **As a Claude artifact:** the same `index.html` still works there, syncing through the Claude account.
- **Opened as a plain file:** works with data saved only in that browser.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app |
| `book.html` | My Book, opened from the My Book section and saving to the same account |
| `stocks.html` | Stock Lab, opened from the Stock Lab section. Needs the one-time setup in `STOCKLAB.md` |
| `supabase/stocklab/`, `supabase/functions/stocklab/` | Stock Lab's tables, daily timer and price function |
| `book-fonts.json` | Open fonts (Carlito, Caladea, Liberation) for CV PDFs |
| `config.js` | Your Supabase URL and publishable key (safe to publish) |
| `manifest.webmanifest`, `icons/` | App name and icons for installing |
| `sw.js` | Offline support and notifications |
| `supabase/schema.sql` | Database tables and security rules |
| `supabase/schedule.sql` | Runs the reminder check every 15 minutes |
| `supabase/functions/daily-reminders/index.ts` | Works out what is due and sends notifications |
| `CHANGELOG.md` | Release notes |

## Privacy

No personal data is ever stored in this repository. Secure notes are encrypted on your device (AES-GCM, PBKDF2) before saving. Never commit backup files (`mydesk-backup-*.json`), or any secret / service_role key or the notification private key.

## Updating

Replace `index.html`, bump `CACHE` in `sw.js`, update `CHANGELOG.md`, commit as `Release vX.Y`, tag `vX.Y`, push.
