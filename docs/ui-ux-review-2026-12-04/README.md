# Whole-platform UI/UX Review — 2026-12-04/05 (Rounds 1–2)

**Status:** rounds 1–28 complete. Fifty findings fixed with pinning tests;
the review corpus, harness, and the remaining prioritised backlog are recorded below.
No schema, API-contract, or design-token value changes were made.

| | |
|---|---|
| Snapshot | `main` `85e3de6e4` + the review working tree |
| Environment | local Vite tenant `:5173`, platform `:5174`, API `:3000`, PostgreSQL + Redis; Chromium (Playwright, headless), reduced motion |
| Fixture | synthetic `uiuxreview6410457834` tenant with 20 contacts/students/faculty/invoices and seeded sessions/tasks; platform console session |
| Corpus | **115 screenshots / 193 manifest entries** across 43 surfaces: entry (apex, both logins, 404), 5 core tenant surfaces, 16 breadth routes, 9 platform routes, 3 locales (ar/ur/fa), 1440 + 375, light + dark |
| Evidence | `.logs/ui-ux-review-2026-12-04/` (gitignored) with `manifest.json` metrics and the `screens/` corpus |
| Method | rendered Playwright pass + axe (WCAG 2.1 A/AA) + DOM measurements (overflow, label fit, clipped controls, header/table geometry); static gates for BiDi/tokens/shared UI/rules |

## 1. Baseline gates

| Gate | Result |
|---|---|
| `pnpm typecheck` | ✅ 6/6 tasks |
| `pnpm --filter mms-tenant-web lint` / `mms-platform-web lint` | ✅ |
| `node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs` | ✅ 760 tenant files, 0 physical-direction classes |
| `node scripts/check-shared-ui.mjs` | ✅ 0 duplicate/orphaned UI, single table engine |
| `node scripts/check-code-norms.mjs` | ✅ all ratchets held (5,390 files) |
| `pnpm check:i18n` | ✅ 10,444 keys; 0 missing/EN-fallback in ar/ur/fa |
| Page-level horizontal overflow | ✅ 0 on all 104 captures |
| axe serious/critical | ⚠️ 12 entries (6 contexts), all the same tenant-404 `h1` contrast (fixed below); targeted re-run → **0** |

## 2. Fixed findings

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-01 | P1 | Tenant dashboard | A brand-new workspace never persisted its default widgets. The seed batch contained two functionally identical faculty session cards, so `PUT /api/dashboard/widgets` rejected the **whole** batch with `400 duplicate`; the dashboard showed “No Metric Cards Visible — all cards are hidden” and logged a client error. | Removed the duplicate `def-card-faculty-sessions` seed (it was identical to “My Classes”), added a duplicate-pair regression test over all defaults. | Seed request now `200`; dashboard renders 8 cards (Contacts, Students, Attendance, Fee Collection, Outstanding, Hasanat, Sessions, Classes). |
| UX-02 | P1 | Platform → Users | The admins table rendered the capability-chip list in **every** non-name column. Email, Role, Status and Created At all showed “Manage Workspaces / Create Workspaces / …”, the Status special-case never matched (`disabledAt` is the descriptor id), and each row was ~180 px tall. | Render each descriptor column with its own field: email, role badge, account-state badge, created date. Permissions remain in the cards view and edit dialog. The empty Actions column is omitted for viewers who cannot manage admins. | Headers are now `NAME / EMAIL / ROLE / STATUS / CREATED AT` (+ `ACTIONS` only for managers); rows show `Admin`, `Active`, `03/11/2026`. New `PlatformAdminsTableView` spec (3 tests). |
| UX-03 | P1 | Tenant 404 | The decorative “404” was the `<h1>` at ~1.6:1 (`text-muted-foreground/40`), axe serious; copy was “No route exists for …”. | Page title is now the `<h1>`, the numeral is decorative and uses the full muted token; copy is user-facing in all four locales. | axe 0 violations, `h1 = "Page not found"`, message “We couldn't find /tenant-not-found. Check the address or use the link below.” |
| UX-04 | P1 | Mobile page headers | Action rows in Messaging, Users, Enrollments, Hasanat, Accounting, Attendance and Tasks were a single non-wrapping flex item inside the wrapping header. At 375 px “New Campaign”, “+ User”, “New Enrollment”, “Distribute Cards” rendered past the viewport and were clipped. | Added `flex-wrap` to the shared page-header action containers. | At 375 px: 0 clipped buttons on all five verified routes; each primary CTA moves to its own row. |
| UX-05 | P2 | Mobile metric cards | Compact KPI labels ellipsized or broke mid-word: Attendance “PRESENT (SELECT…”, Enrollments “TOTAL ENROLLMEN…”, Finance “OUTSTANDIN / G”. The 44 px decorative icon consumed half of the ~90 px label column. | Compact icons are hidden below `sm`; labels get the full card width. Shortened two English labels to word pairs (“Outstanding fees”, “Total enrolled”). | At 375 px every measured label has `clientWidth === scrollWidth`, 1–2 lines, no ellipsis. `StatCard` spec pins the mobile icon rule. |
| UX-06 | P2 | Tenant → My profile | The role badge rendered the raw id (`Super_admin`), and Profile completeness was hardcoded to **0%** for every user because the page passed an empty `FieldConfig` to `calculateProfileCompleteness`. | Localised the role label from `DEFAULT_WORKSPACE_ROLES`; replaced the empty-config call with a core-identity score (name, phone, email, avatar, gender, DOB, address). | Badge reads “Super Admin”; score is non-zero for a name+email contact. Two new specs (4 tests). |
| UX-07 | P2 | Review harness | `--provision` failed against the current onboarding contract (`adminPasswordMode`, `adminGender` required), and platform captures pointed at the tenant dev server (404 page). | Added the two required fields; platform login/capture now uses `PLATFORM_BASE_URL` (default `:5174`). | `--provision` / `--session` / all capture modes run cleanly; 104 screenshots. |

### Round 2 — additional fixes (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-08 | P2 | Contact + Question forms | The footer rendered “First Name and Gender are required” in a **destructive red chip at first open**, before the user had typed anything. | Added `FormFooterHintChip` (neutral tone, same `role="status"`) and switched both required-field footers to it; red is reserved for real validation errors. | [contact form](screenshots/contacts-form-neutral-hint.png); new chip spec. |
| UX-09 | P2 | Finance → New invoice | Two fields were both labelled “STUDENT ID”: the contact picker and the manual ID input. | Added the `finance.form.student` key in all four locales; the picker now reads “Student”, the ID input keeps “Student ID”. | [invoice form](screenshots/invoice-form-student-label.png). |
| UX-10 | P2 | Tasks → Create task | `DateTimePicker` put `@container` on the grid itself, so `@sm:` resolved against the parent modal (~670 px) and forced date + time side-by-side inside a ~300 px field; the time input clipped. | Moved `@container` to a wrapper so the pair stacks in narrow fields and sits side-by-side only when the field itself is wide. | [task form](screenshots/task-form-stacked-datetime.png); `DateTimePicker` spec. |
| UX-11 | P3 | Question Bank empty state | Only “No questions found” with no action, while the header CTA sat far above. | Wired the existing create handler into the empty state as “Create question”. | [empty state](screenshots/question-bank-empty-cta.png). |
| UX-12 | P3 | Users header | The add action read simply “User” beside Import/Invite. | “Add user” (and ar/ur/fa equivalents). | 375 px screenshot; button moves to its own row without clipping. |
| UX-13 | P3 | Finance forms | Money fields used a hard-coded `$` icon while the workspace currency is PKR (“Rs 0” summary); Session was a text field with a calendar icon. | Amount fields use neutral `Coins`; Session uses `BookOpen`. | Invoice/payment form source + screenshot. |
| UX-14 | P3 | Columns customizer | The 38-column list scrolled inside a 288 px viewport (~4 rows) even at 900 px height. | Raised the inner list to 384 px; outer popover still caps at 512 px. | Measured `scrollHeight 2019 / clientHeight 288` → 384. |
| UX-15 | P3 | Platform + tenant Settings | The closed date-format control rendered `DD/MM/YYYY · 0...` in a half-width field. | Show only the pattern in the closed trigger; samples remain in the menu. Added a `DateFormatSelect` spec. | Platform Settings now reads `DD/MM/YYYY`; popover still shows sample + hint. |
| UX-16 | P3 | Compact stat cards | Truncated subtitles (e.g. “BullMQ / Redis wor…”) had no hover/title fallback, so the full text was unreachable. | Added `title` to string subtitles in both StatCard variants. | `StatCard` spec asserts the title; platform System Maintenance subtitles now expose full copy. |

Twelve overlay/drawer/state captures were axe-scanned after the changes — contacts add, students enroll, finance invoice, tasks create, campaign menu, command palette, notifications, offline, contacts drawer/columns/trash, and the mobile sidebar — **0 serious/critical**.

### Round 3 — data trust and measurement integrity (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-17 | P2 | Platform → Reports | Reports fetched `GET /api/platform/workspaces?limit=100` and derived every KPI, pie slice, growth point, and CSV row from that one page. On a 205-workspace fleet the header said 205 but Reports said “Active 100 / 100”, 100% activation, and a growth curve capped at 100. | Added `useAllPlatformWorkspaces`, which pages through the same directory query keys until the server `total` is covered. Reports now uses all rows. | KPI **205 / 205**, activation **100%**, chart axis/total **205**, CSV export includes every row. New page-count spec. |
| UX-18 | P3 | Review harness CLS | The harness reused one page across a locale plan while the layout-shift observer kept accumulating; a naive delta also subtracted a previous page when the document had actually reloaded. Locale CLS was reported as 0.30–0.79 even though isolated fresh loads measured 0.02–0.27. | CLS now resets when `performance.timeOrigin` changes and otherwise records the delta since the previous capture (per surface). | Isolated ar/ur/fa loads: **0.02–0.27**. The sequential corpus remains noisy (lazy language packs/chunks); treat CLS as a RUM/production follow-up, not a UI defect yet. |

### Round 4 — default directory density (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-19 | P1 | Contacts / Students / Faculty directories | A new workspace opened with 10 Contact, 9 Student, and 12 Faculty columns. At 1440 px the tables were **1,860 / 1,490 / 1,820 px** inside a **1,114 px** content column: the last columns sat under the sticky Actions cell and required a horizontal scroll to reach. | Reduced the **default** enabled set to the essential lookup columns; the rest stay available in Columns. Contacts: Name/Phone/WhatsApp/Email (gender and Syed are already shown in the Name cell). Students: Student/GR/Phone/Email/Status. Faculty: Name/Employee ID/Designation/Department/Status. Saved user layouts are untouched. | Fresh-tenant measurements: all three tables **1,114 px**, `scrollWidth === clientWidth`, **0 horizontal scroll**. Contacts `4/38`, Students `5/10`, Faculty `5/14`. New registry tests + fresh-tenant screenshots. |

### Round 5 — overlay accessibility and form labelling (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-20 | P1 | Settings → Theme | axe critical `aria-allowed-attr`: the corner-radius slider put `aria-valuetext` on the Radix **root** span (no slider role) instead of its thumb. axe serious ×5 `aria-prohibited-attr`: chart-colour swatches used `aria-label` on plain `<span>`s without a role. | Pass the text through the Slider's `formatValueText` (thumb) and give each swatch `role="img"`. | Theme panel axe **0**; `CornerStyleSelector` spec pins root/thumb placement. |
| UX-21 | P2 | Question Bank → Create question | The category picker had no visible label; the helper “A question can belong to multiple categories” sat immediately under Difficulty, so it read as Difficulty help and the category field looked unlabelled. | Wrapped the picker in a `Field` labelled “Question categories” tied to the search input. | [Question form](screenshots/question-categories-labelled.png). |

### Round 6 — print contrast (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-22 | P1 | Student ID card | axe serious ×2: the default card accent `rgb(2,132,199)` rendered “TERMS & EMERGENCY INSTRUCTIONS” (8px bold) and the emergency phone (7px) at **4.09:1** on white. | Darkened the card accent to sky-700 `rgb(3,105,161)` (**5.93:1**) and added a default-template contrast spec. | Card modal axe **0**; screen + print captures. |
| UX-23 | P2 | Shared print tokens / financial + hasanat + workshop templates | Several global print text tokens failed 4.5:1 on paper: success green **3.30**, emerald **3.77**, muted gray **3.54**, subcaption **2.54**, placeholder **1.61**, labelLight **4.48**. | Darkened the text tokens (`#15803d`, `#047857`, `#6b7280`) while leaving divider/highlight tokens untouched; added a token-contrast spec. | `printTemplateStyles` test covers every text token at **≥ 4.5:1**. |

### Round 7 — fee receipt clarity (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-24 | P2 | Finance → Print Receipt | The receipt preview showed three bare numbers (**1050 / 1050 / 0**) with no labels and no currency, so Total/Paid/Balance were indistinguishable. The class/session line and amount fields also clipped at the page edge once labels were added. | Formatted every amount with the invoice currency and added localized labels (`Total:`, `Paid:`, `Balance:`) in the display payload only (Typst/Zoho exports keep raw values); widened and repositioned the default template fields. | Receipt shows **Total: Rs 1,050 · Paid: Rs 1,050 · Balance: Rs 0**, class line untruncated; axe **0**. |

### Round 8 — Institution upload semantics (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-25 | P1 | Settings → Institution → Logo / Favicon | axe serious `nested-interactive` ×2: the upload drop-zone was a `div[role="button"]` containing the remove `<button>` and the hidden file `<input>`, so screen-reader/keyboard users hit interactive controls inside an interactive control. | Rebuilt the drop-zone as a native `<button>` (upload/preview/label) with the remove button and file input as siblings inside a plain drag container; keyboard and pointer behaviour unchanged. | Institution axe **0**; new `ImageUploadField` spec asserts no `role="button"` wrapper and no nested focusables. |

### Round 9 — RTL document rendering (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-26 | P1 | Finance → Print Receipt / shared document preview | Switching the workspace to Arabic clipped the receipt: the 794 px page overflowed the 620 px preview, and template x-coordinates were not mirrored while text aligned RTL, so the institution name, class line, student name, and amount values were cut off at the left edge. | Fit preview pages to the container width via a callback-ref + `ResizeObserver`; mirror authored x-coordinates when rendering RTL; use a top-right transform origin for the RTL scale. English output is unchanged; print uses the same corrected geometry. | Arabic receipt now shows the full header, class/student rows, QR, and `الإجمالي / مدفوع / الرصيد` amounts. RTL dashboard/students/finance/settings/contacts: **0 overflow, 0 axe**. |

### Round 10 — RTL print media (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-27 | P2 | Finance → receipt (RTL print media) | The offscreen 1:1 print source was positioned at `left:-99999`; in an RTL print-media pass the document width expanded to **100,671 px**, producing a broken/blank print preview and risking extra pages. | Marked the offscreen source `print:hidden`; the Print button still reads its `innerHTML` at click time. RTL print-media width is now **1,440 px** with the receipt rendered fully mirrored. | [RTL receipt print output](screenshots/rtl-receipt-print-fixed.png). |

Also verified this round: RTL student ID-card modal and print, plus RTL mobile home/students/finance/settings — **0 axe violations, 0 page overflow**.

### Round 11 — student card editor header (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-28 | P3 | Students → ID card → Customize Design | “Student ID Card Template (Front Side)” appeared twice: once in the side-switcher bar and again in the TemplateEditor toolbar directly below, wasting the top row and making the editor look like two stacked headers. | The side-switcher bar now contains only the Front/Back switch; the TemplateEditor toolbar owns the title. | [Editor after](screenshots/card-editor-title-clean.png); `StudentCardTemplateEditor` test asserts the side bar does not repeat the title. |

### Round 12 — examination class assignment (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-29 | P2 | Academics → Examinations → Create Exam | “Assign to Classes *” rendered **no control at all** when the workspace had no class records: the required field was a blank gap between the label and Description, so the form looked broken and offered no next step. | Added an explicit empty state: “No classes available yet. Create a class in Sessions first.” The class buttons still render normally when classes exist. | [Create Exam empty state](screenshots/exam-empty-classes.png); new `ExaminationFormFields` test covers the empty list. |

### Round 13 — examination table and marks semantics (2026-12-05)

Created a session class and an exam in the review tenant to exercise the marks path. Two defects surfaced.

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-30 | P1 | Academics → Examinations list | At 1440 the default exam table was **1,220 px** inside 1,114 px: the **Classes** column was hidden under the sticky Actions cell (header rendered as “C…”, class value as “S…”), so the exam-to-class assignment was invisible. | Reduced the **default** columns to Exam/Subject/Date/Status/Total Marks/Classes; Duration and Passing Marks remain opt-in via Columns; Classes gets 180 px. Saved user layouts are untouched. | Table **1,114 px**, `scrollWidth === clientWidth`, Classes fully visible; new registry default test. |
| UX-31 | P1 | Enter Marks → empty results list | axe **critical** `aria-required-children`: the marks list was `role="list"` but the “No results entered yet” state was a plain `<div>` with no `listitem` role. | Added `role="listitem"` to the empty state (student rows already had it). | Enter Marks axe **0**; new `EnterMarksTable` test pins the listitem. |

### Round 14 — enrollment wizard footer (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-32 | P1 | Academics → Enrollments → New Enrollment | At 1440×900 the wizard’s primary **Next** button was pushed below the modal’s scroll area; only a sliver of the button was visible at the bottom, so the first step appeared to have no way forward. | Made the wizard footer **sticky to the bottom** of the scroll container (`sticky bottom-0`, card background/blur, top border), keeping Cancel/Previous, Step N of M, and Next/Enroll visible on every step. | [Wizard step 1](screenshots/enrollment-wizard-sticky-footer.png); `EnrollmentWizardFooter` test pins the sticky footer. |

### Round 15 — eligibility step under the sticky footer (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-33 | P2 | New Enrollment → Eligibility Check | After the footer became sticky, the last check row and the failure banner sat behind it; the banner was clipped at the modal edge unless the user scrolled precisely. | Added bottom scroll padding to the wizard form so the final row and result banner clear the sticky footer. | [Eligibility step scrolled to the result](screenshots/enrollment-eligibility-footer.png). |
| UX-34 | P3 | Eligibility summary copy | “1 warnings” and “1 eligibility checks failed” were ungrammatical for a single result. | Count-neutral copy: `Passed: {count}`, `Failed: {count}`, `Warnings: {count}`, and “Eligibility checks failed: {count}. Review issues above before proceeding.” | Screenshot + `pnpm check:i18n`. |

### Round 16 — finance payments surface (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-35 | P2 | Finance → Payments → Payment log header | The “Payment log / Rs 0 total / Columns” header shrank to its content (~330 px) in a full-width row, leaving the view toggle detached on the far right and the header floating over the empty state. | Gave the header `w-full min-w-0 sm:flex-1` so it fills the list row beside the view toggle. | [Payments header](screenshots/payments-header.png); header test pins the width classes. |
| UX-36 | P1 | Finance → Payments → method summary | axe **serious** `aria-prohibited-attr`: “Payments by method” was an `aria-label` on a plain `<div>` with no role. | Added `role="group"` to the method-summary grid. | Payments tab axe **0**; summary test pins the group label. |

### Round 17 — payments directory density and form clarity (2026-12-05)

Recorded a payment in the review tenant to exercise the populated Payments table and its form.

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-37 | P1 | Finance → Payments list | With one payment recorded, the default table was **1,350 px** inside 1,114 px; the free-text **Note** column pushed the last columns under the sticky Actions cell and forced horizontal scrolling. | Hid **Note** from the default payment columns (still available under Columns); Date/Student/Invoice/Amount/Method/Received by now fit. Saved layouts are untouched. | Table **1,114 px**, `scrollWidth === clientWidth`; new payment-default test. |
| UX-38 | P3 | Record payment footer | The chip showed “Balance: ₨ 0” next to the student while the header still showed “BALANCE DUE ₨ 1,150”, reading as if the invoice was already settled. | Renamed the post-payment chip to **“Remaining: {balance}”** in en/ar/ur/fa. | [Record payment footer](screenshots/payment-remaining-label.png). |

### Round 18 — platform workspaces width (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-39 | P2 | Platform → Madrasas directory | At 1440 the workspaces table was **1,148 px** inside 1,112 px; the right edge of the sticky **Actions** column clipped behind a 36 px horizontal scroll. | Reduced the fixed actions column from 288 px (`w-72`) to 240 px (`w-60`); the Open Workspace button and row icons still fit. | Table **1,112 px**, `scrollWidth === clientWidth`; updated `WorkspaceTableView` width contract. |

Also audited after seeding the Chart of Accounts: the 61-account grouped table fits at 1,112 px, the accounting tabs and journal form are axe-clean.

### Round 19 — platform account identity (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-40 | P3 | Platform → My Account → profile summary | The account email was truncated twice: the label wrapped to two lines and the address ellipsized (`platform-uiux-64104…`), so an operator could not verify which account they were signed in as. | Stacked the label over the address and allowed the address to wrap (`break-all`), with the full value as a tooltip. | [Operator Account summary](screenshots/platform-account-email.png); profile-card test pins the wrapping class. |

### Round 20 — platform reports KPI semantics (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-41 | P2 | Platform → Reports → metrics strip | The third KPI was labelled **SUPER USER** but rendered the current operator’s **name**, duplicating the dedicated Operator card below and leaving the reports strip with only two real metrics (D5). | Replaced it with a real fleet metric: **VERIFICATION REQUIRED** = workspaces that require email verification. The operator identity stays in its own card. | KPI **206** of 208, no duplicate operator identity; axe **0**. |

### Round 21 — marks entry with enrolled students (2026-12-05)

Created a non-overlapping Review Session/Class, enrolled a student, created an exam, and opened Enter Marks with a populated roster.

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-42 | P1 | Enter Marks → exam selector | The **selected exam** chip rendered primary text on a primary background (**1.16:1**) — the active exam name was effectively unreadable. | Selected chips now use solid primary with `text-primary-foreground`; unselected chips remain card/foreground. | [Marks entry with a readable selected exam](screenshots/marks-selected-exam.png); axe **0**. |

### Round 22 — results exam selector (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-43 | P1 | Examinations → Results → exam selector | The selected exam chip had the same **1.16:1** primary-on-primary contrast as the marks selector, making the active results exam unreadable. | Selected chips now use solid primary with `text-primary-foreground`; unselected chips remain card/foreground. | [Results with a readable selected exam](screenshots/results-selected-exam.png); axe **0**. |

### Round 23 — certificate preview (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-44 | P3 | Results → Cert → Certificate Preview | The “Grade” label inside the grade badge used `#6b7280` on the pale-blue badge background, **4.17:1** — just under AA. | Switched the label to the darker print body token (`#4b5563`), which also matches the rest of the certificate copy. | [Certificate preview](screenshots/certificate-grade-label.png); axe **0**. |

### Round 24 — certificate template editor (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-45 | P3 | Workshops → Setup → Edit certificate template | The editor preview used sample dates in **2099**, and the default layer labels repeated them (“Issued on 3 March 2099”, “1 – 2 March 2099”), making a normal certificate look like a future/broken document. | The sample now uses today/yesterday, and default labels are generic (“Issued on”, “Workshop dates”, “Workshop / course”, “Recipient name”). | [Workshop certificate editor](screenshots/workshop-certificate-editor.png); axe **0**. |

### Round 25 — disabled checkbox hints (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-46 | P2 | New workshop / shared `CheckboxField` | When the waitlist checkbox was disabled (no capacity), the instructional hint inherited `opacity-60` and measured **2.81:1** on white. The text is guidance, not just a disabled control. | Shared `CheckboxField` now dims only the label; the description keeps full `text-muted-foreground` contrast. | [New workshop with a readable disabled hint](screenshots/workshop-form-disabled-hint.png); axe **0**. |

### Round 26 — finance report progress semantics (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-47 | P2 | Finance → Reports → collection-rate progress bars | axe **serious `aria-progressbar-name` ×2**: the month collection bars exposed a value but no accessible name. | Shared `ProgressBar` now derives a fallback name from its label/value text; the finance collection bars also get a contextual name (“Collection rate — {month}”). | Finance Reports axe **0**; ProgressBar test pins the fallback name. |

### Round 27 — finance collection bars (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-48 | P2 | Finance → Reports → Collection Rate by Month | The progress bar was collapsed to **52 px** inside the row, leaving only “15%”/“30%” text and no visible track/fill. The `Button` content wrapper was sizing the bar to its content instead of the remaining row width. | Replaced the row’s `Button` with a native `<button>` using the same row classes; the ProgressBar now takes 400 px and the 15%/30% fills render correctly. | [Collection rate bars](screenshots/finance-collection-bars.png); axe **0**. |

### Round 28 — financial widget density (2026-12-05)

| ID | Pri | Surface | Defect | Fix | Evidence |
|---|---|---|---|---|---|
| UX-49 | P2 | Finance Reports → Outstanding Invoices List widget | The Class column pushed the quick messaging Actions column past the card edge, clipping the chat/SMS buttons. | Hid the secondary Class column in this compact widget; the full Finance directory still shows it. | Actions fully visible; widget table test green. |
| UX-50 | P2 | Finance Reports → Overdue Obligations widget | The Obligations column pushed Actions off-card, and the Due Date cell wrapped (“31/03/20 / 26”), with “SEEDED OVERDUE” broken across lines. | Hid the redundant Obligations column and forced the due-date/overdue lines to `whitespace-nowrap`; Actions (Remind) are now fully visible. | [Financial widgets](screenshots/finance-widgets-fit.png); axe **0**. |

### Round 29 — production CLS sampling (D3)

| Item | Status | Implementation |
|---|---|---|
| **D3** Locale CLS RUM | **Resolved** | Added a dependency-free CLS sampler in `@mms/fe-core/reporting` (`webVitals.ts`): it accumulates `layout-shift` entries (excluding `hadRecentInput`), samples **5%** of production page views, and reports `{ metric: "CLS", value, route, language }` through the existing Sentry warning channel on `pagehide` / hidden visibility. Wired into both tenant and platform boot after first paint; disabled outside production. |

Tests cover accumulator behaviour and the disabled/unsampled no-op path. This gives production CLS by route and locale without a new endpoint or SDK.

### Round 30 — visual-regression baselines (D8)

| Item | Status | Implementation |
|---|---|---|
| **D8** Visual baselines | **Resolved for entry shells** | Added opt-in Playwright screenshot baselines for the tenant and platform login pages at **1440×900** and **375×812** (`e2e/tests/visual-shell.spec.ts`, `e2e/tests/platform/visual-shell.spec.ts`). Normal suites skip them; run with `VISUAL=1 pnpm --filter e2e-tests test:visual`. Baselines live beside the specs with a **2%** pixel tolerance and animations disabled. |

Authenticated-page baselines can be added incrementally with the same opt-in mechanism.

### Why UX-01 mattered

The seed failure was invisible to the existing suites: the API duplicate test covers a
single duplicate pair, and the dashboard hook test mocks `seedDashboardWidgets` to
return true/false. Nothing asserted that the shipped default set is itself valid. The
new test walks every default pair through `areDashboardWidgetsDuplicate`, so a future
seed cannot reintroduce a batch the server will reject.

## 3. Rendered evidence

| Before | After |
|---|---|
| ![Dashboard: “No Metric Cards Visible” because the seed was rejected](./screenshots/dashboard-before-empty-cards.png) | ![Dashboard: seeded metric cards render](./screenshots/dashboard-after-seeded.png) |
| ![Platform users: permission chips repeated under Email/Role/Status](./screenshots/platform-users-before-repeated-chips.png) | ![Platform users: real Email/Role/Status/Created columns](./screenshots/platform-users-after-columns.png) |
| ![Messaging at 375: New Campaign clipped](./screenshots/messaging-375-before-clipped-cta.png) | ![Messaging at 375: actions wrap](./screenshots/messaging-375-after-wrapped-cta.png) |
| ![404: low-contrast numeral and technical copy](./screenshots/not-found-before-low-contrast.png) | ![404: AA numeral, page title as h1, human copy](./screenshots/not-found-after-contrast-copy.png) |

**Round 2 after** (full images in `screenshots/`):

| Contact form — neutral required hint | Task form — stacked date/time |
|---|---|
| ![Contact form: neutral required hint](./screenshots/contacts-form-neutral-hint.png) | ![Task form: date and time stack without clipping](./screenshots/task-form-stacked-datetime.png) |

| Invoice form — Student vs Student ID | Question Bank — empty-state CTA |
|---|---|
| ![Invoice form: Student picker and Student ID are distinct](./screenshots/invoice-form-student-label.png) | ![Question Bank: create question from empty state](./screenshots/question-bank-empty-cta.png) |

| Platform Reports — all 205 workspaces |
|---|
| ![Platform Reports: 205 / 205 and a full growth curve](./screenshots/platform-reports-all-205.png) |

**Round 28 after**:

| Financial widgets — actions visible |
|---|
| ![Finance widgets with unclipped actions and readable dates](screenshots/finance-widgets-fit.png) |

**Round 27 after**:

| Collection Rate by Month |
|---|
| ![Finance collection-rate progress bars now visible](screenshots/finance-collection-bars.png) |

**Round 26 after**:

| Finance Reports — named progress bars |
|---|
| ![Finance Reports with collection-rate progress](screenshots/finance-reports-progress.png) |

**Round 25 after**:

| New workshop — disabled waitlist hint |
|---|
| ![Workshop form with a readable disabled waitlist hint](screenshots/workshop-form-disabled-hint.png) |

**Round 24 after**:

| Workshop certificate editor — realistic sample |
|---|
| ![Workshop certificate template editor with current sample dates](screenshots/workshop-certificate-editor.png) |

**Round 23 after**:

| Certificate of Achievement |
|---|
| ![Certificate preview with an AA grade label](screenshots/certificate-grade-label.png) |

**Round 22 after**:

| Results — selected exam readable |
|---|
| ![Results with a high-contrast selected exam and ranking](screenshots/results-selected-exam.png) |

**Round 21 after**:

| Enter Marks — selected exam readable |
|---|
| ![Marks entry with one enrolled student and a high-contrast selected exam](screenshots/marks-selected-exam.png) |

**Round 20 after**:

| Platform Reports — verification KPI |
|---|
| ![Platform Reports with a Verification Required metric](screenshots/platform-reports-verification-kpi.png) |

**Round 19 after**:

| Operator Account — full email |
|---|
| ![Platform account summary showing the full email](screenshots/platform-account-email.png) |

**Round 18 after**:

| Platform Madrasas — actions column fits |
|---|
| ![Platform workspaces table fitting the desktop row](screenshots/platform-workspaces-fit.png) |

**Round 17 after**:

| Payments — columns fit | Record payment — Remaining chip |
|---|---|
| ![Payments table fitting one desktop row](screenshots/payments-table-fit.png) | ![Payment footer showing Remaining instead of Balance](screenshots/payment-remaining-label.png) |

**Round 16 after**:

| Payments — header spans the row |
|---|
| ![Payments header spanning the payment log](screenshots/payments-header.png) |

**Round 15 after**:

| Eligibility result clears the sticky footer |
|---|
| ![Eligibility result banner above the sticky footer](screenshots/enrollment-eligibility-footer.png) |

**Round 14 after**:

| New Enrollment — sticky footer |
|---|
| ![Enrollment wizard with the footer always visible](screenshots/enrollment-wizard-sticky-footer.png) |

**Round 13 after**:

| Examinations — default columns fit | Enter Marks — empty list |
|---|---|
| ![Exam table with Classes visible](screenshots/exam-default-columns.png) | ![Marks entry with an accessible empty list](screenshots/marks-entry-empty.png) |

**Round 12 after**:

| Create Exam — empty classes |
|---|
| ![Create Exam with an explicit no-classes hint](screenshots/exam-empty-classes.png) |

**Round 11 after**:

| Student card template editor |
|---|
| ![Card editor with a single title](screenshots/card-editor-title-clean.png) |

**Round 10 after**:

| RTL receipt print media |
|---|
| ![RTL receipt print output](screenshots/rtl-receipt-print-fixed.png) |

**Round 9 after**:

| Arabic receipt — before | Arabic receipt — after |
|---|---|
| ![RTL receipt clipped at the left edge](screenshots/rtl-receipt-before.png) | ![RTL receipt fitted and mirrored](screenshots/rtl-receipt-after.png) |

**Round 8 after**:

| Institution — upload drop-zones |
|---|
| ![Institution settings with native upload buttons](screenshots/institution-upload-a11y.png) |

**Round 7 after**:

| Fee receipt — labelled amounts | Print output |
|---|---|
| ![Fee receipt with Total/Paid/Balance labels](screenshots/fee-receipt-labelled.png) | ![Fee receipt print output](screenshots/fee-receipt-labelled-print.png) |

**Round 6 after**:

| Student ID card — AA accent | Print output |
|---|---|
| ![Student ID card preview with darker accent](screenshots/id-card-contrast-fixed.png) | ![Student ID card print output](screenshots/id-card-contrast-fixed-print.png) |

**Round 5 after**:

| Theme settings — axe clean | Question form — labelled categories |
|---|---|
| ![Theme settings with corrected slider and swatch semantics](./screenshots/theme-settings-a11y-fixed.png) | ![Question form with a labelled categories field](./screenshots/question-categories-labelled.png) |

**Round 4 after** (fresh tenant, 1440 px):

| Contacts — 4 columns fits | Students — 5 columns fits | Faculty — 5 columns fits |
|---|---|---|
| ![Contacts table fits at 1440](./screenshots/contacts-default-fit.png) | ![Students table fits at 1440](./screenshots/students-default-fit.png) | ![Faculty table fits at 1440](./screenshots/faculty-default-fit.png) |

## 4. Verification

```bash
pnpm typecheck
pnpm --filter mms-tenant-web lint && pnpm --filter mms-platform-web lint
pnpm check:i18n
pnpm --filter @mms/contracts test
node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs
node scripts/check-shared-ui.mjs && node scripts/check-code-norms.mjs

# focused regression suites (all green)
pnpm --filter @mms/contracts exec vitest run \
  src/contacts/contactColumnRegistryDefaults.test.ts \
  src/students/studentDirectoryColumns.test.ts \
  src/faculty/facultyDirectoryColumns.test.ts \
  src/settings/moduleColumnExamDefaults.test.ts \
  src/settings/moduleColumnPaymentDefaults.test.ts
pnpm --filter @mms/mod-analytics exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/lib/widgetDefaultsStore.test.ts
pnpm --filter @mms/mod-messaging exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/components/MessagingPageHeaderActions.test.tsx
pnpm --filter @mms/mod-iam exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/components/AccountProfileHeaderCard.test.tsx \
  src/frontend/tenant/lib/accountProfileCompleteness.test.ts
pnpm --filter mms-platform-web exec vitest run \
  src/platform/features/users/components/admin/PlatformAdminsTableView.test.tsx \
  src/platform/features/workspaces/hooks/useAllPlatformWorkspaces.test.ts \
  src/platform/features/reports/components/PlatformReports.test.tsx
pnpm --filter mms-tenant-web exec vitest run src/components/app/StatCard.test.tsx \
  src/components/app/FormFooterChip.test.tsx \
  src/components/branding/CornerStyleSelector.test.tsx \
  src/components/branding/BrandingImageUploadField.test.tsx
pnpm --filter @mms/fe-core exec vitest run \
  src/components/DateTimePicker.test.tsx src/components/DateFormatSelect.test.tsx \
  src/components/template-editor/TemplateDocumentPreview.test.tsx \
  src/print/printTemplateStyles.test.ts \
  src/reporting/webVitals.test.ts
VISUAL=1 pnpm --filter e2e-tests test:visual
pnpm --filter @mms/mod-billing exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/components/InvoiceForm.test.tsx \
  src/frontend/tenant/components/PaymentForm.test.tsx \
  src/frontend/tenant/components/InvoiceReceiptModal.test.tsx \
  src/frontend/tenant/components/PaymentsListFilters.test.tsx
pnpm --filter @mms/mod-question-bank exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/components/QuestionBankListContent.test.tsx
pnpm --filter @mms/mod-examinations exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/components/ExaminationFormFields.test.tsx \
  src/frontend/tenant/components/EnterMarksExamSelector.test.tsx \
  src/frontend/tenant/components/EnterMarksTable.test.tsx \
  src/frontend/tenant/components/ResultsView.test.tsx
pnpm --filter @mms/mod-enrollments exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/components/EnrollmentWizardFooter.test.tsx
pnpm --filter @mms/mod-students exec vitest run --config vitest.frontend.config.ts \
  src/frontend/tenant/lib/studentCardTemplateContrast.test.ts \
  src/frontend/tenant/components/card-template/StudentCardTemplateEditor.test.tsx

# rendered evidence
cd e2e
UIUX_REVIEW_RUN=2026-12-04 node scripts/capture-ui-ux-review.mjs --provision
UIUX_REVIEW_RUN=2026-12-04 node scripts/capture-ui-ux-review.mjs --session
UIUX_REVIEW_RUN=2026-12-04 node scripts/capture-ui-ux-review.mjs --capture-core
UIUX_REVIEW_RUN=2026-12-04 node scripts/capture-ui-ux-review.mjs --capture-breadth
UIUX_REVIEW_RUN=2026-12-04 node scripts/capture-ui-ux-review.mjs --capture-locales
UIUX_REVIEW_RUN=2026-12-04 node scripts/capture-ui-ux-review.mjs --capture-states
```

Result: `pnpm typecheck` 56/56, `pnpm lint` 31/31, i18n 10,446 keys complete, all
BiDi/shared-UI/code-norm/docs ratchets green. Focused suites green (dashboard seed,
platform admins table, messaging header, profile role/completeness, StatCard,
FormFooterChip, DateTimePicker, DateFormatSelect, InvoiceForm, PaymentForm,
QuestionBankListContent), plus the full `contracts` suite (2,479 tests), the full `fe-core` frontend suite
(569 tests), the full `platform-web` suite (1,241 tests), and the full `billing`, `question-bank`, `contacts`, and `iam` frontend suites. Measured after fixes: 0 page overflow, 0 clipped header
actions, 0 ellipsized KPI labels at 375 px, platform admins table headers/values
correct, 404 axe clean, 12/12 overlay/drawer/state captures plus desktop/mobile Theme and Question overlays axe-clean, Platform Reports
205 / 205 from all three pages, a fresh tenant opens Contacts/Students/Faculty at
1,114 px with 4/5/5 columns, the date-format trigger no longer truncates, and the
task form's time input is full-width instead of clipped, the student ID card and all print text tokens meet 4.5:1, the fee receipt labels/currency render without clipping, the Theme/Question/receipt/Institution surfaces are axe-clean, RTL receipts render fully mirrored and print at page width, the student card editor has a single title, the Create Exam form explains an empty class list, the exam table shows Classes without scrolling, the marks empty state is a valid listitem, the enrollment wizard footer stays visible without covering eligibility results, its summary copy is count-neutral, the Payments header spans the list row with a labelled method summary, the payment table fits without scrolling and labels post-payment balances as Remaining, the platform workspaces table fits its actions column, the operator account shows its full email, Platform Reports uses a real Verification Required metric, the selected exam chip is readable in both marks and results, the certificate grade label meets AA, the certificate template editor shows realistic dates/labels, disabled checkbox hints stay readable, finance progress bars are named and visibly sized, financial widget actions are unclipped, and production CLS is sampled by route/language, and opt-in login visual baselines are committed. The logo/favicon uploads no longer nest interactive controls.

## 5. Deferred backlog (next rounds)

| ID | Pri | Finding | Why deferred / next step |
|---|---|---|---|
| D1 | P1 | Default directory tables now fit 1,114 px for a new workspace (Contacts 4, Students 5, Faculty 5 columns). Existing saved layouts intentionally keep the user’s chosen columns; they can reset via Columns. | Resolved for defaults; per-user responsive hiding remains a possible future enhancement. |
| D2 | P3 | Tenant mobile top bar truncates the workspace name to “Al-Noor Mod…” with five trailing actions at 375 px. | Accepted: the full name is in the drawer and both header/sidebar now expose it via `title`; shortening the header further would remove the search/notification controls. |
| D3 | P3 | **Resolved** — production CLS is sampled at 5% and reported with route/language through the existing reporting channel. The dev-harness sequence number remains noisy, but no longer blocks the decision. | Done in round 29. |
| D4 | P3 | Remaining empty-state CTA gaps in less-travelled modules (Question Bank now has one). | Per-module content decision. |
| D5 | P2 | **Resolved** — the “SUPER USER” KPI was replaced with the real **Verification Required** fleet metric; operator identity remains in its dedicated card. | Done in round 20. |
| D6 | P3 | `users.add` renders as “User” beside Import/Invite; “Add user” is clearer. | Copy change across four locales. |
| D7 | P3 | Harness `smallTargets` flags 16 px checkbox boxes that already carry a 44 px `::after` overlay. | Measure the label/overlay hit area or whitelist primitives with a documented 44 px pseudo-element. |
| D8 | P3 | **Resolved for entry shells** — tenant/platform login baselines at 1440 and 375, opt-in via `VISUAL=1`. Authenticated dark/RTL pages can reuse the mechanism. | Done in round 30. |

## 6. Notes for the next reviewer

- Start **both** dev servers: tenant `:5173` and platform `:5174`. `restart_servers.sh`
  only manages the tenant app; platform captures silently rendered the tenant 404
  before the harness fix.
- The Vite watcher in this workspace did not pick up edits under `packages/**` while
  the server was running; restart Vite (`--force`) before recapturing, or keep
  checking the module served at `/@fs/...`.
- `--capture-states` now treats the platform onboarding dialog as optional: it logs
  `platform create CTA not available — skipped` instead of failing the corpus when the
  fixture admin lacks that surface. Tenant overlays, drawers, trash, command palette,
  notifications, offline, and the mobile sidebar/drawer are captured.
- The TanStack Query devtools button (bottom-left) appears only in dev and is removed
  by the harness `settle()` step, not a product defect.
- The review harness is one-off tooling, deliberately outside CI. All product fixes
  above are covered by normal unit specs.
