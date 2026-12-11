# NEET Ranker

Test analysis and mistake tracker for NEET aspirants, part of NEELAXMI.
Live site: https://testanalysis.neelaxmi.site

## Features
- NEET marking (+4 / −1) with a score out of 720
- Subject-wise entry with mistake types, weak chapters and time spent
- Full mock, part test, chapter test and PYQ filters
- Target score, exam countdown and "what to fix next" advice
- Indicative rank from the last three full mocks
- CSV export and print / PDF report
- Email, Google and Yahoo sign-in with password reset

## Files
| File | Purpose |
|---|---|
| `index.html` | Public landing page and calculator |
| `dashboard.html`, `dashboard.js` | The app (Firebase Auth + Firestore) |
| `scoring.js` | Scoring and rank bands shared by both pages |

## Run locally
Serve the folder over HTTP, for example `python3 -m http.server`, and open `dashboard.html`.
Opening the file directly will not work because `dashboard.js` is a module.

## Data
Results are stored at `users/{uid}/testResults`. Firestore security rules must limit each user to their own path.
The target score and exam date are saved only in the browser.

## License
See [LICENSE](LICENSE). Developed by MRIDUL.
