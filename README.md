# HRM

HR, attendance and payroll for small, single-shift offices in India.

This is version 1 with made-up data. The screens and the salary calculations are real. The database, real sign-in and reading real attendance files come next.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

Then open the address it prints. "See as employee" at the bottom right shows the employee's phone view, and the arrow beside it starts the sample again.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it |
| `npm test` | Checks the salary calculations and how the parts connect |
| `npm run build` | Checks types and makes the files for a web server |

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/payroll` | Salary calculations, with tests. Knows nothing about screens, so it can move to the server as it is |
| `src/store.ts` | Everything the app remembers, and every action that changes it |
| `src/screens` | One file for each place in the menu |
| `src/ui`, `src/charts` | Buttons, forms, pop-ups and charts used everywhere |
| `src/styles.css` | Every colour, size and speed, listed at the top |
| `src/data/seed.ts` | The made-up company |

## Before real use

- An accountant has to confirm the PF, ESI, professional tax and TDS rules. The rates here are samples.
- The sample keeps its data in the browser and accepts any password. Do not enter real people.
- The bank file has a plain layout. It still has to be matched to your bank's.
- The text uses the font already on each device: SF Pro on Apple devices. Apple's licence doesn't allow shipping SF Pro with the app.

Icons are from [Lucide](https://lucide.dev/license) (ISC licence).
