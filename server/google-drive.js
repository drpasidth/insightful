// Google Drive helpers: OAuth 2.0 (read-only) and listing/downloading CSV files and Google Sheets.

// drive.readonly lists/downloads files; spreadsheets.readonly reads individual Sheet tabs.
const SCOPE = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly';
const SHEETS_MIME = 'application/vnd.google-apps.spreadsheet';
export const MAX_DRIVE_FILE_BYTES = 10 * 1024 * 1024; // same 10 MB limit as CSV upload

// cfg = { clientId, clientSecret, redirectUri }, resolved by the server (admin settings or .env).
export function isGoogleConfigured(cfg) {
  return Boolean(cfg?.clientId && cfg?.clientSecret && cfg?.redirectUri);
}

export function buildAuthUrl(cfg, state) {
  const { clientId, redirectUri } = cfg;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(cfg, fields) {
  const { clientId, clientSecret } = cfg;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...fields }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error('Google sign-in could not be completed. Try connecting again.');
  return data;
}

export function exchangeCode(cfg, code) {
  return tokenRequest(cfg, { grant_type: 'authorization_code', code, redirect_uri: cfg.redirectUri });
}

export async function accessTokenFromRefresh(cfg, refreshToken) {
  const data = await tokenRequest(cfg, { grant_type: 'refresh_token', refresh_token: refreshToken });
  return data.access_token;
}

async function driveGet(accessToken, pathAndQuery, { raw = false } = {}) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/${pathAndQuery}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401 || response.status === 403) throw new Error('Google Drive access was denied. Reconnect Google Drive.');
  if (response.status === 404) throw new Error('The file was not found or is not shared with you.');
  if (!response.ok) throw new Error('Google Drive request failed. Try again.');
  return raw ? response : response.json();
}

export async function listDriveFiles(accessToken) {
  const q = `trashed = false and (mimeType = '${SHEETS_MIME}' or mimeType = 'text/csv' or name contains '.csv')`;
  const data = await driveGet(accessToken, `files?${new URLSearchParams({
    q,
    fields: 'files(id,name,mimeType,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
  })}`);
  return (data.files || []).map((file) => ({
    id: file.id,
    name: file.name,
    kind: file.mimeType === SHEETS_MIME ? 'sheet' : 'csv',
    modifiedTime: file.modifiedTime,
  }));
}

// Accepts a full Google Sheets URL or a bare spreadsheet ID. Returns '' if neither looks valid.
export function parseSpreadsheetId(input) {
  const text = String(input || '').trim();
  const fromUrl = text.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{10,200})/);
  if (fromUrl) return fromUrl[1];
  return /^[A-Za-z0-9_-]{20,200}$/.test(text) ? text : '';
}

async function sheetsGet(accessToken, pathAndQuery) {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${pathAndQuery}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401 || response.status === 403) {
    throw Object.assign(new Error('Google Sheets access was denied. Disconnect Google Drive and connect again to grant Sheets access. The Google Sheets API must also be enabled in your Google Cloud project.'), { status: 403 });
  }
  if (response.status === 404) throw new Error('The spreadsheet was not found or is not shared with you.');
  if (!response.ok) throw new Error('Google Sheets request failed. Try again.');
  return response.json();
}

export async function listSpreadsheetTabs(accessToken, spreadsheetId) {
  const data = await sheetsGet(accessToken, `${spreadsheetId}?fields=properties.title,sheets.properties(title)`);
  return {
    title: data.properties?.title || 'Spreadsheet',
    tabs: (data.sheets || []).map((sheet) => sheet.properties?.title).filter(Boolean),
  };
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Reads one tab and returns { name, buffer } as CSV. The first row is the header.
export async function downloadSheetTab(accessToken, spreadsheetId, spreadsheetTitle, tabTitle) {
  const range = encodeURIComponent(`'${tabTitle.replace(/'/g, "''")}'`);
  const data = await sheetsGet(accessToken, `${spreadsheetId}/values/${range}?valueRenderOption=FORMATTED_VALUE`);
  const rows = data.values || [];
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  if (!width) throw new Error('That tab is empty.');
  const csv = rows.map((row) => Array.from({ length: width }, (_, i) => csvCell(row[i])).join(',')).join('\n');
  const buffer = Buffer.from(csv, 'utf8');
  if (buffer.length > MAX_DRIVE_FILE_BYTES) throw new Error('The tab is larger than 10 MB.');
  return { name: `${spreadsheetTitle} - ${tabTitle}.csv`, buffer };
}

// Reads a sheet shared as "Anyone with the link can view" without any Google login.
// Returns { title, buffer } as CSV (the first tab). Throws if the sheet is private.
export async function downloadPublicSheet(spreadsheetId) {
  const response = await fetch(`https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv`, {
    redirect: 'follow',
    signal: AbortSignal.timeout(30000),
  });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok || contentType.includes('text/html')) {
    throw Object.assign(new Error('This sheet is not public. Share it as "Anyone with the link can view", or connect Google Drive for private sheets.'), { status: 403 });
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_DRIVE_FILE_BYTES) throw new Error('The tab is larger than 10 MB.');
  if (!buffer.length) throw new Error('That sheet is empty.');

  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
  let title = match ? (match[1] || match[2]) : 'Google Sheet';
  try { title = decodeURIComponent(title); } catch { /* keep raw name */ }
  title = title.replace(/\.csv$/i, '') || 'Google Sheet';
  return { title, buffer };
}

// Returns { name, buffer } for a Drive CSV file or a Google Sheet (first sheet, exported as CSV).
export async function downloadDriveFile(accessToken, fileId) {
  const meta = await driveGet(accessToken, `files/${fileId}?fields=id,name,mimeType,size`);
  const isSheet = meta.mimeType === SHEETS_MIME;
  if (!isSheet && meta.mimeType !== 'text/csv' && !String(meta.name).toLowerCase().endsWith('.csv')) {
    throw new Error('Only CSV files and Google Sheets can be imported.');
  }
  if (meta.size && Number(meta.size) > MAX_DRIVE_FILE_BYTES) throw new Error('The file is larger than 10 MB.');

  const response = isSheet
    ? await driveGet(accessToken, `files/${fileId}/export?mimeType=text/csv`, { raw: true })
    : await driveGet(accessToken, `files/${fileId}?alt=media`, { raw: true });
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_DRIVE_FILE_BYTES) throw new Error('The file is larger than 10 MB.');

  const baseName = String(meta.name).replace(/\.[^/.]+$/, '');
  return { name: `${baseName}.csv`, buffer };
}
