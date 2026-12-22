# Insightful — AI Data Analyst

A React/Vite analytics workspace prototype. It includes a responsive dashboard, interactive Recharts visualizations, a CSV uploader, automatic CSV summaries, a prompt-style analysis panel, and a data-source connection dialog.

## Install on a Windows desktop

Requirements: Windows 10 or 11 (64-bit), an internet connection for the first install, and the project's `.env.enc` file with its password (or be ready to create a new configuration). `.env` and `.env.enc` are not stored in git; copy them securely from the original PC.

1. Downlaod zip file from gitrepository
2. Create a new folder. Copy the zip file into that folder and unzip here.
3. You will get all files inside the new folder insightful-main
4. Open insightful-main folder. Find .env file open with notepad.
   Find ADMIN_SETUP_KEY=
   Copy the ADMIN_SETUP_KEY and paste into a new notepad file for using in the first sign in (7).
5. **Run the installer.** Double-click **`setup-and-run.bat`**. It will:
   - install Node.js LTS with `winget` if Node.js 18+ is missing;
   - restore `.env` from `.env.enc` (it asks for the password, 3 attempts) or create a new `.env` with random secrets;
   - install packages, build the app, and add an auto-start shortcut to your Windows Startup folder.
6. **Open the app.** The browser opens **http://localhost:3001**. Keep the console window open; closing it stops the app.
7. **First-time admin sign-up.** On the login page, enter the one-time `ADMIN_SETUP_KEY` from `.env` and create the superuser account.

After the first install, double-click **`run.bat`** to start the app again without reinstalling. To stop auto-start, delete `Insightful-Autorun.lnk` from the Startup folder (run `shell:startup` from the Windows Run dialog).

For manual install, Docker, troubleshooting, and uninstall steps, see [docs/installation-guide.md](docs/installation-guide.md).

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To create a production bundle, use `npm run build`.

## Use the dashboard

- Upload a `.csv` file from **Upload file** (or **Attach data**) to update the chart, KPI cards, dataset preview, and analysis context.
- Use **Ask your data** or one of the suggested questions to generate a quick summary from the currently loaded rows.
- **Connect data** lets you select Google Sheets, Google Drive, a database, or CSV and enter a link/connection string.

## Admin database configuration

After signing in as a superuser, open **Admin settings → Application database** to choose SQLite3, MySQL, or PostgreSQL. For MySQL and PostgreSQL, provide the host, port, database name, username, and password; enable TLS when required by your database provider. Use **Test connection** before **Save and switch**. The server checks the connection, creates its private application-state table, and copies the current workspace state to the selected database. Existing `data/app-data.json` installations are migrated into the default `data/app.db` SQLite database on first start.

Database passwords and OpenRouter credentials are encrypted at rest using `ENCRYPTION_KEY`. Set a stable, private `ENCRYPTION_KEY` in the project-root `.env` before configuring credentials, and back it up securely. Database credentials and data are stored on the server, never in browser storage. The application DB account needs permission to create/read/write the `app_state` table. Protect the SQLite file or database with appropriate access controls and backups.

The Connect data dialog supports live PostgreSQL and MySQL connections. Provide a `postgresql://`/`postgres://` or `mysql://` URL, test the connection, select a table, and load a preview (up to 50 rows) before choosing **Use this data** to display it in the dashboard. Database URLs are sent to the authenticated server for each request and are not saved by this data-source feature. Use TLS as required by your provider (for MySQL, add `?ssl=true` to the URL); only connect to databases and tables you are authorized to access. Google Sheets/Drive live connections are not yet implemented. Choosing an application database under Admin settings still controls where the application stores its own users and settings; it is separate from connecting to external data sources.
