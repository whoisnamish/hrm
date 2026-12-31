# HRM

HR, attendance and payroll for small, single-shift offices in India.

This is version 1 with made-up data. The screens and the salary calculations are real. The database, real sign-in and automatic attendance come next.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

Then open the address it prints. "See as employee" at the bottom right shows the employee's side, and the arrow beside it starts the sample again.

## What it does

- **This month:** what needs doing, what is coming up and what pay costs, then the steps of payroll. Insights points out patterns in attendance, pay, leave and people, worked out by plain rules in `src/insights.ts`.
- **Attendance:** a register filled in by hand, half a month at a time, one square for each person and day. Arriving after the working hours start shows as late. Correcting an older day needs a reason. Payroll can be looked at any time, and locked once the month's attendance is locked.
- **Payroll:** each salary split into basic, HRA and special allowance, with deductions. Payslips, a bank file and a PF and ESI file.
- **People:** a list with each person's full record beside it, and checks for wrong or repeated mobile, PAN, Aadhaar and UAN numbers. Education, previous work, joining and leaving.
- **Leave:** requests, balances and a report.
- **Setup:** company details for payslips and returns, departments, branches, working hours, pay day, pay rules, leave types and who has HR access.
- **Joining:** a new person signs out, chooses "Join your company", enters the company code and fills in their own details. HR reviews them under People, sets the pay and approves, or sends them back with a message.
- **Employee's side:** leave, attendance, payslips with how each was worked out, and their own details. They can change their contact details and fill in what is missing. HR changes the rest.
- **Export:** people, attendance and salaries as CSV files.
- **Create a company:** sign out, then choose "Create a company". It replaces the sample in that browser.

Payroll covers December 2026 only. The Excel upload always loads the same made-up file.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it |
| `npm test` | Checks the salary calculations, the field checks and how the parts connect |
| `npm run build` | Checks types and makes the files for a web server |

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/payroll` | Salary calculations, with tests. Knows nothing about screens, so it can move to the server as it is |
| `src/store.ts` | Everything the app remembers, and every action that changes it |
| `src/lib` | Field checks, dates and the files you can download |
| `src/screens` | One file for each place in the menu |
| `src/ui`, `src/charts` | Buttons, forms, pop-ups and charts used everywhere |
| `src/styles.css` | Every colour, size and speed, listed at the top |
| `src/data/seed.ts` | The made-up company |

## Before real use

- An accountant has to confirm the PF, ESI, professional tax and TDS rules. The rates here are samples.
- The sample keeps its data in the browser and accepts any password. Do not enter real people. Joining works only inside one browser until there is a server.
- Company codes need to be longer or limited in how often they can be tried, and checked on the server.
- The bank file has a plain layout. It still has to be matched to your bank's.
- The text uses the font already on each device: SF Pro on Apple devices. Apple's licence doesn't allow shipping SF Pro with the app.

Icons are from [Lucide](https://lucide.dev/license) (ISC licence).
