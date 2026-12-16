---
name: nghiem-thu
description: Check nail color selection, appointment details and booking without a color. Use before accepting a nail color change and saving it to GitHub.
---

## Why
Let customers choose a shade in advance so the owner can prepare before the appointment.

## Checks
1. Can customers pick their preferred color?
   - **How to check** Read src/client/components/booking.tsx and run npm test.
   - **Pass when** Customers can type their preferred shade on /book and submit it.
2. Does the color appear in the appointment details?
   - **How to check** Run npm test and read src/client/components/booking.tsx and src/client/components/appointment-detail.tsx.
   - **Pass when** The same shade appears on the confirmation and in the owner's calendar appointment.
3. Can customers book without choosing a color?
   - **How to check** Read the field in src/client/components/booking.tsx and run npm test for blank and omitted colors.
   - **Pass when** The field is optional and either booking succeeds.

## Report
| # | Check | Result (PASS / NOT YET / ASK) | What I saw |
|---|---|---|---|
| 1 | Pick a color | | |
| 2 | Color in appointment details | | |
| 3 | Book without a color | | |

Finish with “All 3 pass” or “Not yet: <numbers>” and the smallest next step for each unfinished check.

## Never
Never change code while checking. Never mark a phone check PASS without the learner's answer.
