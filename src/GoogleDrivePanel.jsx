import { useEffect, useState } from 'react';
import { CloudUpload, FileSpreadsheet, FileText, LoaderCircle, RefreshCw, Unlink } from 'lucide-react';
import { apiRequest } from './Auth.jsx';
import { useI18n } from './i18n.jsx';

// Connect data → Google Sheets / Google Drive: sign in once, then pick CSV files or Google Sheets to import.
export default function GoogleDrivePanel({ onImported }) {
  const { t } = useI18n();
  const [status, setStatus] = useState(null); // { configured, connected }
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [importingId, setImportingId] = useState('');
  const [message, setMessage] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [sheetInfo, setSheetInfo] = useState(null); // { spreadsheetId, title, tabs }
  const [sheetTab, setSheetTab] = useState('');
  const [sheetBusy, setSheetBusy] = useState(false);

  const loadStatus = () => apiRequest('/api/google/status')
    .then(setStatus)
    .catch((error) => setMessage(error.message));

  useEffect(() => {
    loadStatus();
    // The OAuth popup reports back with a postMessage when it finishes.
    const onMessage = (event) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'google-drive') return;
      setMessage(event.data.ok ? '' : t('Google Drive connection failed. Try again.'));
      loadStatus();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = () => {
    setMessage('');
    const popup = window.open('/api/google/auth', 'google-drive', 'width=560,height=720');
    if (!popup) setMessage(t('Allow pop-ups for this site to sign in to Google Drive.'));
  };

  const loadFiles = async () => {
    setBusy(true); setMessage('');
    try {
      const result = await apiRequest('/api/google/files');
      setFiles(result.files || []);
      if (!result.files?.length) setMessage(t('No CSV files or Google Sheets were found in your Google Drive.'));
    } catch (error) {
      setMessage(error.message);
      if (/Connect Google Drive first|denied/.test(error.message)) loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file) => {
    setImportingId(file.id); setMessage('');
    try {
      const result = await apiRequest('/api/google/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: file.id }),
      });
      setMessage(result.message || t('File imported.'));
      onImported?.(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setImportingId('');
    }
  };

  const loadSheetTabs = async (event) => {
    event.preventDefault();
    setSheetBusy(true); setMessage(''); setSheetInfo(null);
    try {
      const result = await apiRequest(`/api/google/sheets/tabs?url=${encodeURIComponent(sheetUrl.trim())}`);
      setSheetInfo(result);
      setSheetTab(result.tabs[0] || '');
    } catch (error) {
      setMessage(error.message);
      if (/Disconnect Google Drive/.test(error.message)) loadStatus();
    } finally {
      setSheetBusy(false);
    }
  };

  const importSheetTab = async () => {
    setSheetBusy(true); setMessage('');
    try {
      const result = await apiRequest('/api/google/sheets/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sheetInfo.spreadsheetId, tab: sheetTab }),
      });
      setMessage(result.message || t('Sheet imported.'));
      onImported?.(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSheetBusy(false);
    }
  };

  const disconnect = async () => {
    setMessage('');
    try {
      await apiRequest('/api/google/connection', { method: 'DELETE' });
      setFiles([]);
      loadStatus();
    } catch (error) {
      setMessage(error.message);
    }
  };

  if (!status) return null;

  return (
    <div className="csv-tables-section" style={{ marginBottom: 14 }}>
      <div className="csv-section-head">
        <span className="csv-icon"><CloudUpload size={16}/></span>
        <div>
          <div className="csv-title">{t('Google Drive')}</div>
          <div className="csv-subtitle">{t('Import CSV files and Google Sheets from your Google Drive as database tables.')}</div>
        </div>
      </div>

      {!status.configured && <p className="source-message">{t('Google Drive is not configured on the server. Ask the administrator to set the Google client settings in .env.')}</p>}

      {status.configured && !status.connected && (
        <button type="button" className="primary-btn" onClick={connect}><CloudUpload size={15}/> {t('Connect Google Drive')}</button>
      )}

      {status.configured && status.connected && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button type="button" className="primary-btn" onClick={loadFiles} disabled={busy}>
              {busy ? <LoaderCircle className="spin" size={14}/> : <RefreshCw size={14}/>} {t('Load files from Google Drive')}
            </button>
            <button type="button" className="text-action" onClick={disconnect}><Unlink size={14}/> {t('Disconnect')}</button>
          </div>
          <div className="csv-table-row" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FileSpreadsheet size={15}/><b>{t('Google Sheet as data source')}</b></div>
            <form onSubmit={loadSheetTabs} style={{ display: 'flex', gap: 8 }}>
              <input className="admin-text-input" style={{ flex: 1 }} required value={sheetUrl} onChange={(e) => { setSheetUrl(e.target.value); setSheetInfo(null); }} placeholder={t('Paste Google Sheets link or ID')}/>
              <button type="submit" className="primary-btn" disabled={sheetBusy}>{sheetBusy && !sheetInfo ? <LoaderCircle className="spin" size={14}/> : <RefreshCw size={14}/>} {t('Load tabs')}</button>
            </form>
            {sheetInfo && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sheetInfo.title}</span>
                <select className="admin-text-input" value={sheetTab} onChange={(e) => setSheetTab(e.target.value)}>
                  {sheetInfo.tabs.map((tab) => <option key={tab} value={tab}>{tab}</option>)}
                </select>
                <button type="button" className="csv-table-action" onClick={importSheetTab} disabled={sheetBusy || !sheetTab}>
                  {sheetBusy ? <LoaderCircle className="spin" size={14}/> : t('Import tab')}
                </button>
              </div>
            )}
            <small style={{ opacity: 0.7 }}>{t('Importing again refreshes the table with the latest data in the sheet.')}</small>
          </div>

          {files.length > 0 && (
            <div className="csv-table-list">
              {files.map((file) => (
                <div key={file.id} className="csv-table-row" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
                  {file.kind === 'sheet' ? <FileSpreadsheet size={15}/> : <FileText size={15}/>}
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                  <button type="button" className="csv-table-action" onClick={() => importFile(file)} disabled={Boolean(importingId)}>
                    {importingId === file.id ? <LoaderCircle className="spin" size={14}/> : t('Import')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {message && <p className="source-message">{message}</p>}
    </div>
  );
}
