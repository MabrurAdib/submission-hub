# 📋 Submission Hub

An offline-first Progressive Web App (PWA) built to track student assignment submissions quickly on mobile and desktop, featuring dual Student ID & Name lookup, Excel roster imports, automatic batch classification, and one-click `.xlsx` exports.

🌐 **Live App & Install Link:** [https://mabruradib.github.io/submission-hub/](https://mabruradib.github.io/submission-hub/)  
*(Open this link in any mobile or desktop browser and tap **Install app** / **Add to Home screen** to use it offline.)*

---

## 🆕 What's New in v2

* **Entry by Student ID OR Name:** You no longer have to rely solely on Student IDs. Type either a **Student ID** (e.g., `N243003`) or any part of a **Student Name** (e.g., `Tasnim`) to get instant live matches from your local database.
* **Manual Name Logging:** If a student isn't in your imported roster yet, typing their name and tapping **Add** logs them directly (`MANUAL` ID + `Others` batch) so you never lose track of a submission.
* **Mobile Back Gesture & Button Fix:** Swiping back or pressing the hardware back button while inside an assignment sheet (or any modal) now cleanly closes the modal and returns to the Home screen instead of closing the app.

---

## ✨ Core Features

* **Live Autocomplete & Duplicate Guard:** Matches Student IDs and names as you type, displays batch badges (`ELL-48` vs. `Others`), and prevents accidental duplicate entries in the same assignment sheet.
* **Excel Roster Import & Submission Export:** Import student lists directly from `.xlsx`, `.xls`, or `.csv` files in the **Student Database** tab, and export any assignment's submission table—complete with serial numbers, timestamps, and batches—to `.xlsx`.
* **Flexible Sorting & Search:** Switch between **Entry Order** and **Student ID** sorting inside any assignment, or search across assignment titles, IDs, and names from the home screen.
* **100% Offline & JSON Backup (`💾`):** All data is stored locally in your browser via `localStorage` and cached by a Service Worker (`sw.js`), with full JSON export/import for cross-device backups.

---

## 🚀 Quick Usage

1. **Access & Install:** Open [https://mabruradib.github.io/submission-hub/](https://mabruradib.github.io/submission-hub/) in Chrome, Edge, or Safari and install it to your home screen/desktop.
2. **Load Your Roster:** Go to the **Student Database** tab and tap **📥 Import Excel** (or **+ Add Student**) to populate your student list.
3. **Create an Assignment:** Tap the **+** button on the **Assignments** tab, enter a title, and start typing Student IDs or Names to log submissions with automatic date and time stamps.
4. **Export or Back Up:** Tap **Export XLSX** inside any assignment to download a formatted spreadsheet, or tap **💾** in the top bar to save a full JSON backup.
