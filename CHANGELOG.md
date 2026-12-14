# Changelog

## 1.19.0 — Local Agent Conversation Memory

- Add `public/agent-memory.js`: persist the latest 12 user/assistant messages in browser localStorage with per-message and total-size bounds; tolerate unavailable, corrupt, or full storage.
- Feed up to six recent messages (maximum 1,400 characters) into subsequent Agent runs through the bounded `conversationContext` input as explicitly untrusted context; the newest user instruction remains authoritative.
- Add a visible local-memory indicator and use the existing **Bersihkan riwayat** action to clear persisted Agent history.
- Keep memory on the current browser origin and device; do not upload or synchronize it. Precache the new module and bump the PWA cache/release metadata to v1.19.0.
- Add memory storage, bounds, recovery, context-injection, and release metadata tests without adding dependencies or paid services.


## 1.18.0 — Local Sena Team Leader

- Add `public/sena-local.js`: when a GGUF model is loaded, Sena plans the work, delegates to up to three specialists (Nara, Juno, Kata, Arka, Jejak, Garis, Rupa), checks each result (empty or too-short output is retried once), and writes the final report for the CEO. If the model cannot write the report, a clearly labelled automatic report is used instead.
- Use a rule-based planner on purpose: a small local model rarely returns valid planning JSON and every extra call costs minutes on a phone CPU. Specialist prompts and the synthesis prompt format are guarded by parity tests against `server.js` and `workflow.js`.
- Disclose that Sena and all specialists are roles played in turn by one local model, in the plan summary and on each saved review task.
- Wire the local team into the Koordinasi page through a `transport` parameter on `delegate()`; the backend path, offline templates, and `api()` guard are unchanged. Local runs and Agent runs now share one busy guard for the loaded model.
- Agent: keep the newest tool results when the context budget is exceeded (the old slice dropped them), flag final answers that claim commit, push, merge, deploy, deletion, code execution, or saved files that no Agent tool can perform, return a `verification` summary, and join the Agent system prompt with real newlines.
- UI: neutral dark theme, rounded cards and pill controls, drawer menu for all routes, four-tab bottom navigation, collapsible privacy notice, and a card-style chat composer.
- Bump the service worker cache to v1.18.0 and precache the new script so installed PWAs receive the update.
- Add tests for the Agent changes, local Sena (routing, retries, failures, fallback, prompt budget, parity), and the delegate/UI wiring.

## 1.17.0 — Atomic Workspace Approvals

- Move file proposal approval checks into the same IndexedDB read/write transaction that updates files, project metadata, and proposal status.
- Read the proposal, project, and current project files from that transaction so stale approvals cannot overwrite files created or edited by another tab.
- Make cancellation a transactional status transition; a proposal can only be applied or cancelled once.
- Recheck project file-count, UTF-8 size, path, and content constraints against the transactional snapshot before any file writes are queued.
- Add transaction-focused tests for duplicate approvals, concurrent-tab conflicts, stale creates/updates, cancellation races, and project limits.
- Preserve explicit owner approval, local-only data, and the no-new-dependency/no-paid-service model.

## 1.16.0 — Browser Workspace Storage Hardening

- Bound the pending proposal queue to eight items and 8 MiB of combined UTF-8 before/after content, enforced inside one IndexedDB read/write transaction to prevent concurrent tabs from bypassing the limit.
- Compact applied/cancelled proposals so their old and proposed file contents are not retained as duplicate history.
- Keep only the twelve most recent resolved proposal records and prune older resolved records during workspace refresh; pending proposals are preserved.
- Add regression tests for UTF-8 byte accounting, queue limits, atomic capacity checks, and compact resolved records.
- Preserve local-only storage, explicit file approval, existing project limits, and the no-paid-service/no-API-key model.

## 1.15.1 — Local Web Reader

- Add a local pasted-text reader so articles can be reviewed without calling Jina Reader or consuming its provider request quota.
- Allow the Web Research Agent read tool to process user-supplied article text locally while retaining source URL validation and untrusted-content handling.
- Keep automatic URL reading through Jina as an optional path; provider-enforced rate limits cannot be removed by client-side code.
- Preserve the no-API-key, no-payment, no-credit, and no-new-dependency operating model.

## 1.15.0 — Browser Web Research

- Add a browser-native Web Research workspace that searches open news, encyclopedia, and scholarly metadata sources without Termux, Python, API keys, paid inference, or new dependencies.
- Combine GDELT news search, Indonesian/English Wikipedia, OpenAlex, and Crossref; normalize and deduplicate results with source links and available dates.
- Read user-selected public pages through Jina Reader, with URL validation, request timeouts, and bounded text returned to the local Agent.
- Add local saved references plus Markdown copy/download, and add Agent tools for research search, source reading, and saved reference metadata.
- Keep a direct DuckDuckGo link for broad manual web search; no anonymous full-web SERP is claimed.
- Treat all web results as untrusted data and disclose that public provider requests receive the search query or selected source URL.

## 1.14.0 — Browser Project Workspace

- Add an IndexedDB-backed project workspace that runs in the static PWA without Termux, a Python bridge, an AI API, or a paid service.
- Add browser-local Agent tools to list/create projects, list/read source files, and propose up to ten file changes in one approval-gated batch.
- Store up to 60 text files and 2 MB per project; reject path traversal, hidden/sensitive paths, binary content, and oversized files.
- Add a sandboxed HTML/CSS preview with restrictive Content Security Policy; project JavaScript is deliberately not executed in the preview.
- Add a dependency-free ZIP exporter and focused tests for path validation, CRC-32, ZIP records, and preview isolation.
- Keep the existing local-device workspace unchanged. Browser workspace files stay in this browser origin and are not synchronized or written directly to Android storage.

## 1.13.0 — Multi-step AI Agent core

- Extract the local Agent orchestration loop into a separately tested core module.
- Raise the bounded tool-call budget from three to six and allow one final synthesis decision after tool execution.
- Improve balanced JSON parsing for model responses, including code-fenced JSON and braces inside quoted text.
- Prevent duplicate tool calls with identical arguments, feed tool errors back into the next decision, and stop immediately when a file proposal requires owner approval.
- Cache the Agent core in the PWA shell and add automated unit/integration checks. No new paid API, cloud inference, GitHub write permission, or arbitrary code execution is introduced.

## 1.12.0 — Local Project Intelligence foundation

- Add local retrieval across projects, tasks, notes, reports, and agenda entries using data already stored in this browser.
- Include bounded, relevant project/task/note/report context in the local GGUF assistant prompt; no project data is sent to cloud AI.
- Add Agent tools `project_search` and `project_context` for explicit project-aware retrieval.
- Cache the new module in the PWA shell and add automated tests and syntax checks.
- This is a foundation only: it does not add embeddings, GitHub write access, web search without the local bridge, or sandboxed application execution.

## 1.11.0 — Android PWA without Termux

- Add an installable Progressive Web App shell with a web app manifest, icon, and scoped service worker.
- Add a GitHub Pages workflow publishing only the static `public/` application; no AI API, access token, paid hosting, or cloud inference is introduced.
- Document the no-Termux Android path and distinguish browser-local features from Python loopback workspace tools.
- Cache only the same-origin application shell; do not cache workspace API responses or third-party requests.
- Preserve the Termux launcher for local File Workspace and local Agent tools.

## 1.10.0 — Free Web Search for Local Agent

- Add an optional `web_search` tool to the local GGUF Agent through the loopback Python bridge.
- Send only the bounded search query to DuckDuckGo; do not send workspace files, chat history, or secrets.
- Return at most five HTTPS search results and treat their content as untrusted input.
- Keep local inference, approval-first workspace writes, public GitHub read-only access, and the no-paid-services operating model.
- Align package, lockfile, UI, backup metadata, documentation, and release tests to v1.10.0.

## 1.9.0 — Local AI Agent Tool Loop

- Add a constrained tool-calling loop powered by the user-selected local GGUF model.
- Allow workspace listing/reading, public GitHub listing/reading, and syntax-only checks.
- Allow the model to draft local file changes as reviewable proposals; require explicit owner confirmation before saving.
- Limit each instruction to three tool steps and reject malformed or unknown model actions.
- Treat repository and workspace contents as untrusted data; do not expose secrets, delete files, write to GitHub, or execute project programs.
- Keep general web search, private GitHub repositories, remote commits/push, shell execution, deployment, payments, and credits out of this release.

## 1.8.0 — Read-only Public GitHub Explorer

- Add a browser-based explorer for public GitHub repositories and text files.
- Use unauthenticated HTTPS GET requests only; no personal access token, login, repository write, commit, or push.
- Validate owner/repository, branch, and relative paths; display text files up to 512 KB and provide clipboard copy.
- Show the remaining public REST request allowance and explain the 60-request-per-hour unauthenticated limit.
- Keep local workspace data and AI chat out of GitHub requests; add tests for read-only boundaries.
- Keep internet-wide search, private repository access, AI tool-calling, arbitrary code execution, deployment, payments, and credits out of this release.

## 1.7.0 — Approval-first Local Project Workspace

- Add a loopback-only local workspace bridge for Android/Termux and Windows/Python.
- Add bounded text-file browsing and reading inside a dedicated workspace folder.
- Require a proposed change, before/after preview, and explicit approval before creating or replacing a file.
- Reject traversal, symlinks, hidden/sensitive paths, unsupported file types, and oversized content.
- Add syntax-only Python, JavaScript, and JSON checks; project code is never executed.
- Add Android and Windows launchers plus automated API security tests.
- Keep GitHub access, internet research, autonomous tool-calling, arbitrary code execution, deployment, payments, credits, and subscriptions out of this release.

## 1.6.0 — Browser-local Generative Assistant

- Add an optional generative assistant powered by a user-selected local GGUF model in the browser through WebAssembly.
- Run model inference on-device with CPU-only, single-thread settings and a short context/output budget for modest hardware.
- Keep prompts and chat history in the browser; no hosted AI inference, AI API key, payment, credit, subscription, or cloud resource is introduced.
- Load the pinned WebAssembly engine assets from jsDelivr only after the user selects and loads a model; first-time setup requires internet access and a manually downloaded model file.
- Add Android localhost static-file launcher instructions, model/runtime limitations, memory release control, and automated checks.

## 1.5.0 — Personal Notes & Idea Inbox

- Add a personal notes and ideas workspace with six categories.
- Add local note creation, pinned sorting, deletion confirmation, input limits, and note normalization.
- Include notes in local JSON and encrypted backups through the shared state model.
- Keep note operations offline with no API, payment, hosting, cloud resources, or AI calls.


## 1.4.0 — Offline Website Studio

- Add project-specific website content editing for brand, hero, CTA, accent color, feature cards, about, and contact sections.
- Add live preview in a sandboxed iframe without JavaScript or external assets.
- Persist editor content with each local project and export a standalone static HTML file.
- Keep all editing and preview operations in the browser; no AI/API, payment, hosting, or cloud services are introduced.

## 1.3.0 — Forced-offline personal workspace

- Force the frontend into offline-only mode for every protocol, not just `file://`.
- Skip backend health checks and login checks; keep chat and team templates local.
- Block browser API paths before `fetch`, including when the page is opened through localhost.
- Update smoke tests to prove the HTTP-origin app makes no backend/API request.
- Clarify the single-owner and zero-API/no-credit operating model in the guides.

## 1.2.0 — Personal website project workspace

- Added personal website project spaces with six project types and editable project details/status.
- Generate an offline project checklist assigned across research, planning, design, writing, web development, and QA roles.
- Link tasks to projects and filter/search tasks by project.
- Generate and download a standalone responsive HTML website starter locally.
- Enable offline role templates for project coordination without pretending they are model-generated AI.
- Keep all features local: no API, Gemini call, hosting, payment, or cloud credit.

## 1.1.0 — NEXUS PERSONAL

- Rebrand aplikasi menjadi NEXUS PERSONAL untuk satu pemilik/pengguna.
- Tambahkan launcher Windows satu klik untuk membuka HTML lokal tanpa Node.js atau instalasi software tambahan.
- Tambahkan panduan penggunaan pribadi untuk Windows dan Android.
- Pertahankan mode offline: tidak ada API key, layanan AI eksternal, hosting, atau kredit cloud.
- Perjelas batas privasi: tanpa login/PIN dan data aktif localStorage belum dienkripsi.

## 1.0.0 — Fondasi rilis offline-first

- Menyelaraskan versi sumber pada `package.json`, `package-lock.json`, label UI, dan metadata backup.
- Menulis ulang README agar langkah demo offline, batas penggunaan AI, penyimpanan lokal, backup, dan status backend dijelaskan secara konsisten.
- Memperbarui panduan demo offline dan menambahkan catatan keamanan operasional.
- Menambahkan tes metadata rilis untuk mendeteksi perbedaan versi aplikasi dan dokumentasi.
- Tidak mengaktifkan layanan AI, API key, deployment, hosting, pembayaran, atau resource cloud.
- Status rilis: fondasi demo lokal/offline. Ini bukan pernyataan bahwa backend siap produksi publik atau multi-pengguna.

## 0.9.0 — Password-encrypted local backups

- Added password-protected backup export and restore using AES-256-GCM and PBKDF2-SHA-256.
- Preserved plain JSON backup compatibility and documented that active browser storage remains unencrypted.
- Added tests for round-trip, random salt/IV, wrong passwords, tampering, metadata validation, and size limits.

## 0.8.0 — Local CSV exports

- Added browser-local operational report and task-detail CSV exports.
- Added CSV formula-injection protection and tests.

## 0.7.0 — Dashboard and operational reports

- Added task metrics, status breakdowns, employee assignment summaries, and daily/weekly operational reports.

## 0.6.0 — Local task search and filters

- Added local task search, combined filters, sorting, and reset controls.

## 0.5.0 — Local task detail editing

- Added validation and audit history for task title, owner, priority, and due-date edits.

## 0.4.0 — Local JSON backup and restore

- Added browser-local JSON backup and restore with schema checks and size limits.

## 0.3.6 — Offline demo

- Added an offline browser mode with AI controls disabled and API requests blocked.

## 0.3.5 and earlier

- Backend API, authentication hardening, task workflow, UI improvements, and integration tests. See the commit history for detailed changes.
