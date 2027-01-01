# HRM

HR, attendance and payroll for small, single-shift offices in India.

Companies sign in and share one database, hosted on Supabase. A made-up company is there to look around in. Automatic attendance comes next.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

Then open the address it prints and sign in, or choose "Look around with made-up data". There, "See as employee" at the bottom right shows the employee's side, and the arrow beside it starts the sample again.

## What it does

- **Overview:** what needs doing, what is coming up and what pay costs. Insights points out patterns in attendance, pay, leave and people, worked out by plain rules in `src/insights.ts`. Each one opens the numbers behind it, from `src/insight-detail.ts`.
- **Attendance:** a register filled in by hand, half a month at a time, one square for each person and day. Arriving after the working hours start shows as late. Correcting an older day needs a reason. Payroll can be looked at any time, and locked once the month's attendance is locked.
- **Payroll:** each salary split into basic, HRA and special allowance, with deductions. Three steps: Extras, Check and Pay. Every salary has a draft payslip from the first day, and a final one with a bank file and a PF and ESI file once payroll is locked. Someone who leaves gets final pay with its own payslip.
- **People:** counts of what needs attention above a table of everyone, each opening a full record, and checks for wrong or repeated mobile, PAN, Aadhaar and UAN numbers. Education, previous work, joining and leaving. Each record shows how long someone has been there, whether their job is confirmed, and who they report to.
- **Reporting:** a chart of who reports to whom, under People. HR changes it there, and every change is kept in the history.
- **Leave:** requests, balances and a report.
- **Sales:** HR sets each salesperson's target for the month. The Sales team adds its own sales, and the whole team sees who sold what. It shows for companies with a department that has Sales in its name.
- **Documents:** offer letters and agreements on each person's record, which only HR and that person can open. HR can ask them to agree to one. Rules for everyone are in Setup.
- **Setup:** company details and logo with a payslip preview that follows them, departments, branches, pay rules, salary structure, working hours, probation, leave types, holidays and who has HR access.
- **Joining:** a new person chooses "Join your company" on the sign-in page, enters the company code and fills in their own details. HR reviews them under People, sets the pay and approves, or sends them back with a message.
- **Employee's side:** one Home page with today's check-in, leave, attendance and pay. Each card opens its full version, down to how a payslip was worked out. Their own details are on a second page. They can change their contact details and fill in what is missing. HR changes the rest.
- **Export:** people, attendance and salaries as CSV files.
- **Create a company:** on the sign-in page. Whoever creates it is its HR manager, and can give others HR access in Setup.
- **Logins:** HR signs in with an email, everyone else with their mobile. Adding a person shows a first password once, and they choose their own when they sign in. Changes by others appear within half a minute.
- **Months:** once payroll is locked and its files are downloaded, HR opens the next month. Raises, advances, income tax and new rates carry over. Late leave and raises dated back become arrears or a deduction, and a salary still on hold stays payable.

The sample stays on December 2026. Uploading people from Excel only works there, with a made-up file.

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
| `src/cloud.ts` | Signing in, loading a company and saving every change |
| `src/clock.ts` | Whether the sample or a real company is open, today's date and the month being paid |
| `supabase/migrations` | The tables, and the rules for who may read and change what |
| `supabase/functions/account` | Makes logins and looks up company codes |
| `supabase/tests` | Checks of those rules. Run them on an empty PostgreSQL, as the first line of `access.sql` says |

## Before real use

- An accountant has to confirm the PF, ESI, professional tax and TDS rules. The rates here are samples. Also ask how to treat PF and ESI on arrears and incentives, and unused leave when someone leaves.
- Nobody can reset a forgotten password by email yet. HR resets it on the person's page, so give a second person HR access.
- Emails and mobiles aren't checked with a message, so HR should compare a joiner's details with their documents before approving.
- Balances don't start again by themselves in a new year. HR sets them under Leave.
- The bank file has a plain layout. It still has to be matched to your bank's.
- The text uses the font already on each device: SF Pro on Apple devices. Apple's licence doesn't allow shipping SF Pro with the app.

Icons are from [Lucide](https://lucide.dev/license) (ISC licence).
