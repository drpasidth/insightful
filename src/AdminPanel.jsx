import React, { useEffect, useState } from 'react';
import { ArrowDownRight, Check, CloudUpload, Database, Eye, EyeOff, FileSpreadsheet, KeyRound, LoaderCircle, LockKeyhole, Plus, RefreshCw, Save, Settings2, ShieldCheck, UserRound, Users, X } from 'lucide-react';
import { apiRequest } from './Auth.jsx';
import { LanguageSwitch, translate, useI18n } from './i18n.jsx';

const defaultModels = ['openai/gpt-4o-mini', 'openai/gpt-4o', 'anthropic/claude-3.7-sonnet', 'google/gemini-2.5-flash-preview', 'deepseek/deepseek-chat-v3-0324', 'meta-llama/llama-3.3-70b-instruct'];

export default function AdminPanel({ onClose, onUserUpdate, user }) {
  const { t } = useI18n();
  const [settings, setSettings] = useState(null);
  const [databaseSettings, setDatabaseSettings] = useState(null);
  const [databaseForm, setDatabaseForm] = useState({ type: 'sqlite3', filename: 'data/app.db', host: '', port: '3306', database: '', user: '', password: '', ssl: false });
  const [databaseBusy, setDatabaseBusy] = useState(false);
  const [users, setUsers] = useState([]);
  const [modelList, setModelList] = useState(defaultModels.map((id) => ({ id, name: id })));
  const [model, setModel] = useState(defaultModels[0]);
  const [customModel, setCustomModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [keyVisible, setKeyVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sheetTest, setSheetTest] = useState(null); // { ok, text } shown right under the Sheet ID field
  const [refreshing, setRefreshing] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showAddUser, setShowAddUser] = useState(false);
  const [accountName, setAccountName] = useState(user.name || '');
  const [accountEmail, setAccountEmail] = useState(user.email || '');
  const [accountCurrentPassword, setAccountCurrentPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [googleState, setGoogleState] = useState(null);
  const [googleForm, setGoogleForm] = useState({ clientId: '', clientSecret: '', redirectUri: '' });
  const [googleBusy, setGoogleBusy] = useState(false);
  const [sheetState, setSheetState] = useState({ connected: false, source: null });
  const [sheetId, setSheetId] = useState('');
  const [sheetBusy, setSheetBusy] = useState(false);

  const applyGoogleState = (state) => {
    setGoogleState(state);
    setGoogleForm({ clientId: state.clientId || '', clientSecret: '', redirectUri: state.redirectUri || state.suggestedRedirectUri || '' });
  };

  const load = async () => {
    setError('');
    try {
      const [config, accounts, databaseConfig, google, sheet] = await Promise.all([apiRequest('/api/admin/settings'), apiRequest('/api/admin/users'), apiRequest('/api/admin/database'), apiRequest('/api/admin/google'), apiRequest('/api/admin/google-sheet')]);
      applyGoogleState(google);
      setSheetState(sheet);
      setDatabaseSettings(databaseConfig.database);
      setDatabaseForm((form) => ({ ...form, ...databaseConfig.database, type: databaseConfig.database.type, password: '' }));
      setSettings(config);
      setModel(config.model);
      setUsers(accounts.users);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const changeDatabaseField = (field, value) => setDatabaseForm((form) => ({ ...form, [field]: value }));
  const testDatabase = async () => {
    setDatabaseBusy(true); setError(''); setMessage('');
    try { const result = await apiRequest('/api/admin/database/test', { method: 'POST', body: JSON.stringify({ ...databaseForm, port: Number(databaseForm.port) || undefined }) }); setMessage(result.message); }
    catch (err) { setError(err.message); }
    finally { setDatabaseBusy(false); }
  };
  const saveDatabase = async (event) => {
    event.preventDefault(); setDatabaseBusy(true); setError(''); setMessage('');
    try {
      const result = await apiRequest('/api/admin/database', { method: 'PUT', body: JSON.stringify({ ...databaseForm, port: Number(databaseForm.port) || undefined }) });
      setDatabaseSettings(result.database); setDatabaseForm((form) => ({ ...form, ...result.database, password: '' })); setMessage(`${t('Database connection saved. New application data will use {type}.', { type: t(result.database.type === 'sqlite' ? 'SQLite3 (local file)' : result.database.type === 'mysql' ? 'MySQL' : 'PostgreSQL') })}`);
    } catch (err) { setError(err.message); }
    finally { setDatabaseBusy(false); }
  };

  const refreshModels = async () => {
    setRefreshing(true); setError('');
    try {
      const data = await apiRequest('/api/ai/models');
      if (!data.models.length) throw new Error(t('OpenRouter did not return available models.'));
      setModelList(data.models);
      setMessage(`${t('Loaded {n} models from your OpenRouter account.', { n: data.models.length })}`);
    } catch (err) { setError(err.message); }
    finally { setRefreshing(false); }
  };

  const saveSettings = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const data = await apiRequest('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ model: customModel.trim() || model, ...(apiKey.trim() ? { openRouterApiKey: apiKey.trim() } : {}) }) });
      setSettings((current) => ({ ...current, ...data })); setModel(data.model); setCustomModel(''); setApiKey(''); setMessage(t('OpenRouter settings saved securely on the server.'));
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  // The Google OAuth popup reports back when the superuser finishes connecting Drive.
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'google-drive') return;
      apiRequest('/api/admin/google-sheet').then(setSheetState).catch(() => {});
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Checks that the ID is readable with the connected Google account, without importing anything.
  const testSheet = async () => {
    const id = sheetId.trim();
    if (!id) { setSheetTest({ ok: false, text: t('Enter a Google Sheet ID first.') }); return; }
    setSheetBusy(true); setError(''); setMessage(''); setSheetTest(null);
    try {
      const result = await apiRequest('/api/admin/google-sheet/test', { method: 'POST', body: JSON.stringify({ url: id }) });
      setSheetTest({ ok: true, text: result.mode === 'public'
        ? `${t('Connection OK')} (${t('public sheet, no Google login needed')}): "${result.title}"`
        : `${t('Connection OK')} (${t('Google Drive')}): "${result.title}" · ${result.tabs.length} ${t('tab(s)')} (${result.tabs.join(', ')})` });
    } catch (err) { setSheetTest({ ok: false, text: translate(err.message) }); }
    finally { setSheetBusy(false); }
  };

  // Connect a sheet by its ID only; the first tab is imported. Used for a new sheet or to switch tabs (tab set).
  const connectSheet = async (event, tab) => {
    event?.preventDefault();
    const source = sheetState.source;
    const id = tab ? source.spreadsheetId : sheetId.trim();
    setSheetBusy(true); setError(''); setMessage('');
    try {
      const result = await apiRequest('/api/admin/google-sheet', { method: 'PUT', body: JSON.stringify({ url: id, tab: tab || '' }) });
      setSheetState((current) => ({ ...current, source: result.source }));
      setSheetId('');
      setMessage(`${t('Google Sheet connected.')} ${result.message || ''}`.trim());
    } catch (err) { setError(err.message); }
    finally { setSheetBusy(false); }
  };

  const refreshSheet = async () => {
    setSheetBusy(true); setError(''); setMessage('');
    try {
      const result = await apiRequest('/api/admin/google-sheet/refresh', { method: 'POST' });
      setSheetState((current) => ({ ...current, source: result.source }));
      setMessage(result.message || t('Google Sheet refreshed.'));
    } catch (err) { setError(err.message); }
    finally { setSheetBusy(false); }
  };

  const saveGoogle = async (event) => {
    event.preventDefault(); setGoogleBusy(true); setError(''); setMessage('');
    try {
      const data = await apiRequest('/api/admin/google', { method: 'PUT', body: JSON.stringify(googleForm) });
      applyGoogleState(data);
      setMessage(t('Google Drive settings saved. Users can now connect Google Drive.'));
    } catch (err) { setError(err.message); }
    finally { setGoogleBusy(false); }
  };

  const clearGoogle = async () => {
    if (!window.confirm(t('Remove the Google settings saved in the app? Users will need to reconnect Google Drive.'))) return;
    setGoogleBusy(true); setError(''); setMessage('');
    try {
      const data = await apiRequest('/api/admin/google', { method: 'DELETE' });
      applyGoogleState(data);
      setMessage(t('Saved Google settings removed.'));
    } catch (err) { setError(err.message); }
    finally { setGoogleBusy(false); }
  };

  const addUser = async (event) => {
    event.preventDefault(); setError(''); setMessage(''); setBusy(true);
    try {
      const data = await apiRequest('/api/admin/users', { method: 'POST', body: JSON.stringify({ name: newName, email: newEmail, password: newPassword }) });
      setUsers((current) => [...current, data.user]); setNewName(''); setNewEmail(''); setNewPassword(''); setShowAddUser(false); setMessage(`${t('Account created for {email}.', { email: data.user.email })}`);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const toggleUser = async (account) => {
    setError(''); setMessage('');
    try {
      const data = await apiRequest(`/api/admin/users/${account.id}`, { method: 'PATCH', body: JSON.stringify({ active: !account.active }) });
      setUsers((current) => current.map((userItem) => userItem.id === data.user.id ? data.user : userItem));
      setMessage(t(data.user.active ? '{email} enabled.' : '{email} disabled.', { email: data.user.email }));
    } catch (err) { setError(err.message); }
  };

  const updateAccount = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const data = await apiRequest('/api/admin/account', { method: 'PUT', body: JSON.stringify({ name: accountName, email: accountEmail, currentPassword: accountCurrentPassword }) });
      onUserUpdate?.(data.user); setAccountCurrentPassword(''); setMessage(t('Superuser account details updated.'));
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const updatePassword = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await apiRequest('/api/admin/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword: nextPassword }) });
      setCurrentPassword(''); setNextPassword(''); setShowPasswordForm(false); setMessage(t('Superuser password updated.'));
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const models = [...new Map([...modelList, ...(model && !modelList.some((item) => item.id === model) ? [{ id: model, name: model }] : [])].map((item) => [item.id, item])).values()];

  return <div className="modal-backdrop admin-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-heading"><header className="admin-header"><div className="admin-header-icon"><Settings2 size={20}/></div><div><h2 id="admin-heading">{t('Admin settings')}</h2><p>{t('Manage OpenRouter, models and workspace users.')}</p></div><LanguageSwitch /><button className="icon-btn" onClick={onClose} aria-label={t('Close admin settings')}><X size={19}/></button></header>{loading ? <div className="admin-loading"><LoaderCircle className="spin" size={20}/> {t('Loading admin settings…')}</div> : <><div className="admin-who"><span><ShieldCheck size={14}/></span><div><b>{user.name}</b><small>{t('Superuser')} · {user.email}</small></div><span className="admin-secure">{t('SERVER-SECURED')}</span></div>{error && <div className="admin-message admin-message-error" role="alert">{translate(error)}</div>}{message && <div className="admin-message admin-message-success" role="status"><Check size={14}/>{message}</div>}
    <section className="admin-section"><div className="admin-section-title"><span className="admin-section-icon"><Database size={16}/></span><div><h3>{t('Application database')}</h3><p>{t('Select the database used for workspace accounts, settings, and app data.')}</p></div></div><form onSubmit={saveDatabase}><label className="admin-label" htmlFor="database-type">{t('Database engine')}</label><select className="admin-text-input" id="database-type" value={databaseForm.type} onChange={(e) => { const type = e.target.value; changeDatabaseField('type', type); if (type === 'mysql') changeDatabaseField('port', '3306'); if (type === 'postgresql') changeDatabaseField('port', '5432'); }}><option value="sqlite3">{t('SQLite3 (local file)')}</option><option value="mysql">{t('MySQL')}</option><option value="postgresql">{t('PostgreSQL')}</option></select>{databaseForm.type === 'sqlite3' ? <><label className="admin-label" htmlFor="sqlite-filename">{t('SQLite database file')}</label><input className="admin-text-input" id="sqlite-filename" required value={databaseForm.filename || ''} onChange={(e) => changeDatabaseField('filename', e.target.value)} placeholder="data/app.db"/><div className="admin-help">{t('Use an absolute path or a path relative to the server data directory. Existing application data is copied when you switch databases.') }</div></> : <><div className="admin-model-row"><div style={{flex:1}}><label className="admin-label" htmlFor="db-host">{t('Host')}</label><input className="admin-text-input" id="db-host" required value={databaseForm.host || ''} onChange={(e) => changeDatabaseField('host', e.target.value)} placeholder="localhost"/></div><div style={{width:95}}><label className="admin-label" htmlFor="db-port">{t('Port')}</label><input className="admin-text-input" id="db-port" type="number" required min="1" max="65535" value={databaseForm.port || ''} onChange={(e) => changeDatabaseField('port', e.target.value)}/></div></div><label className="admin-label" htmlFor="db-name">{t('Database name')}</label><input className="admin-text-input" id="db-name" required value={databaseForm.database || ''} onChange={(e) => changeDatabaseField('database', e.target.value)} placeholder="analytics"/><label className="admin-label" htmlFor="db-user">{t('Username')}</label><input className="admin-text-input" id="db-user" required value={databaseForm.user || ''} onChange={(e) => changeDatabaseField('user', e.target.value)} placeholder={t('Database user')}/><label className="admin-label" htmlFor="db-password">{t('Password')} <span>{databaseSettings?.passwordHint && databaseSettings.type === databaseForm.type ? t('Saved · leave blank to keep') : t('Required')}</span></label><input className="admin-text-input" id="db-password" type="password" autoComplete="new-password" value={databaseForm.password || ''} onChange={(e) => changeDatabaseField('password', e.target.value)} placeholder={databaseSettings?.passwordHint && databaseSettings.type === databaseForm.type ? t('Leave blank to keep saved password') : t('Database password')} required={!(databaseSettings?.passwordHint && databaseSettings.type === databaseForm.type)}/><label className="admin-label"><span><input type="checkbox" checked={databaseForm.ssl === true} onChange={(e) => changeDatabaseField('ssl', e.target.checked)}/> {t('Use TLS/SSL')}</span></label></>}<div className="admin-help">{t('Database passwords are encrypted with the server ENCRYPTION_KEY. Keep a private backup before switching databases.') }</div><div className="admin-model-row"><button className="admin-refresh" type="button" onClick={testDatabase} disabled={databaseBusy}>{databaseBusy ? <LoaderCircle className="spin" size={14}/> : <Check size={14}/>}<span>{t('Test connection')}</span></button><button className="admin-save" type="submit" disabled={databaseBusy}>{databaseBusy ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} {t('Save and switch')}</button></div></form></section>
    <section className="admin-section"><div className="admin-section-title"><span className="admin-section-icon"><ShieldCheck size={16}/></span><div><h3>{t('Superuser account')}</h3><p>{t('Update the name and email shown for your administrator account.')}</p></div></div><form onSubmit={updateAccount}><label className="admin-label" htmlFor="superuser-name">{t('Name')}</label><input className="admin-text-input" id="superuser-name" required maxLength={80} value={accountName} onChange={(e) => setAccountName(e.target.value)}/><label className="admin-label" htmlFor="superuser-email">{t('Email address')}</label><input className="admin-text-input" id="superuser-email" type="email" required maxLength={254} value={accountEmail} onChange={(e) => setAccountEmail(e.target.value)}/><label className="admin-label" htmlFor="account-current-password">{t('Confirm with current password')}</label><input className="admin-text-input" id="account-current-password" type="password" required autoComplete="current-password" value={accountCurrentPassword} onChange={(e) => setAccountCurrentPassword(e.target.value)}/><button className="admin-save" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} {t('Save account details')}</button></form></section>
    <section className="admin-section"><div className="admin-section-title"><span className="admin-section-icon"><KeyRound size={16}/></span><div><h3>{t('OpenRouter provider')}</h3><p>{t('Set a server-side API key and default analysis model.')}</p></div></div><form onSubmit={saveSettings}><label className="admin-label" htmlFor="openrouter-key">{t('API key')} <span>{settings?.openRouterConfigured ? t('Configured · {hint}', { hint: settings.openRouterKeyHint }) : t('Not configured')}</span></label><div className="admin-input-wrap"><KeyRound size={15}/><input id="openrouter-key" type={keyVisible ? 'text' : 'password'} autoComplete="new-password" spellCheck="false" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={settings?.openRouterConfigured ? t('Leave blank to keep current key') : 'sk-or-v1-…'}/><button type="button" aria-label={keyVisible ? t('Hide API key') : t('Show API key')} onClick={() => setKeyVisible(!keyVisible)}>{keyVisible ? <EyeOff size={15}/> : <Eye size={15}/>}</button></div><div className="admin-help">{t('The key is stored only by the API server; it is never returned to the browser.') }</div><label className="admin-label" htmlFor="default-model">{t('Default model')}</label><div className="admin-model-row"><select id="default-model" value={model} onChange={(e) => setModel(e.target.value)}>{models.map((item) => <option key={item.id} value={item.id}>{item.name ? `${item.name} (${item.id})` : item.id}</option>)}</select><button className="admin-refresh" type="button" onClick={refreshModels} disabled={refreshing || !settings?.openRouterConfigured} title={t('Load models from OpenRouter')}>{refreshing ? <LoaderCircle className="spin" size={15}/> : <RefreshCw size={15}/>}<span>{t('Refresh models')}</span></button></div><label className="admin-label" htmlFor="custom-model">{t('Custom model ID')} <span>{t('Optional')}</span></label><input className="admin-text-input" id="custom-model" value={customModel} onChange={(e) => setCustomModel(e.target.value)} placeholder={t('e.g. provider/model-name')}/><button className="admin-save" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} {t('Save OpenRouter settings')}</button></form></section>
    <section className="admin-section"><div className="admin-section-title"><span className="admin-section-icon"><CloudUpload size={16}/></span><div><h3>{t('Google Drive')}</h3><p>{t('Google OAuth client used for Google Sheets and Google Drive imports.')}</p></div></div><form onSubmit={saveGoogle}><label className="admin-label" htmlFor="google-client-id">{t('Client ID')} <span>{googleState?.source === 'app' ? t('Saved in app') : googleState?.source === 'env' ? t('From .env') : t('Not configured')}</span></label><input className="admin-text-input" id="google-client-id" required value={googleForm.clientId} onChange={(e) => setGoogleForm((f) => ({ ...f, clientId: e.target.value }))} placeholder="123456-abc.apps.googleusercontent.com"/><label className="admin-label" htmlFor="google-client-secret">{t('Client secret')} <span>{googleState?.clientSecretSaved ? t('Saved · leave blank to keep') : t('Required')}</span></label><input className="admin-text-input" id="google-client-secret" type="password" autoComplete="new-password" value={googleForm.clientSecret} onChange={(e) => setGoogleForm((f) => ({ ...f, clientSecret: e.target.value }))} placeholder={googleState?.clientSecretSaved ? t('Leave blank to keep saved secret') : 'GOCSPX-…'} required={!googleState?.clientSecretSaved}/><label className="admin-label" htmlFor="google-redirect">{t('Redirect URI')}</label><input className="admin-text-input" id="google-redirect" required value={googleForm.redirectUri} onChange={(e) => setGoogleForm((f) => ({ ...f, redirectUri: e.target.value }))}/><div className="admin-help">{t('Add this exact address to "Authorized redirect URIs" in Google Cloud Console:')} <code>{googleState?.suggestedRedirectUri}</code></div><div className="admin-help">{t('The secret is encrypted on the server and never sent back to the browser.')}</div><div className="admin-model-row">{googleState?.source === 'app' && <button className="admin-refresh" type="button" onClick={clearGoogle} disabled={googleBusy}><X size={14}/><span>{t('Remove saved settings')}</span></button>}<button className="admin-save" type="submit" disabled={googleBusy}>{googleBusy ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} {t('Save Google settings')}</button></div></form></section>
    <section className="admin-section"><div className="admin-section-title"><span className="admin-section-icon"><FileSpreadsheet size={16}/></span><div><h3>{t('Google Sheet data source')}</h3><p>{t('Import one tab of a Google Sheet as a database table. Refresh it to load the latest data.')}</p></div></div><div className="admin-help">{t('Public sheets (Anyone with the link can view) need no Google login.')}</div>{sheetState.source && <><div className="admin-help"><b>{sheetState.source.title}</b> · {t('Tab')}: {sheetState.source.tab || t('first tab')} · {t('{n} rows', { n: sheetState.source.rowCount })} · {t('Last import')}: {new Date(sheetState.source.lastImportedAt).toLocaleString()}</div><div className="admin-model-row"><button className="admin-refresh" type="button" onClick={refreshSheet} disabled={sheetBusy}>{sheetBusy ? <LoaderCircle className="spin" size={14}/> : <RefreshCw size={14}/>}<span>{t('Refresh now')}</span></button>{sheetState.source.tabs?.length > 1 && <select className="admin-text-input" aria-label={t('Sheet tab')} value={sheetState.source.tab} disabled={sheetBusy} onChange={(e) => connectSheet(null, e.target.value)}>{sheetState.source.tabs.map((tab) => <option key={tab} value={tab}>{tab}</option>)}</select>}</div></>}<form onSubmit={connectSheet}><label className="admin-label" htmlFor="sheet-id">{t('Google Sheet ID')}</label><div className="admin-model-row"><input className="admin-text-input" id="sheet-id" style={{ flex: 1 }} required value={sheetId} onChange={(e) => setSheetId(e.target.value)} placeholder={t('e.g. 1AbC…xyz (from the sheet link)')}/><button className="admin-refresh" type="button" onClick={testSheet} disabled={sheetBusy}>{sheetBusy ? <LoaderCircle className="spin" size={14}/> : <RefreshCw size={14}/>}<span>{t('Test connection')}</span></button><button className="admin-save" type="submit" disabled={sheetBusy}><Save size={15}/> {t('Save and import')}</button></div></form>{sheetTest && <div className={`admin-message ${sheetTest.ok ? 'admin-message-success' : 'admin-message-error'}`} role={sheetTest.ok ? 'status' : 'alert'}>{sheetTest.ok && <Check size={14}/>}{sheetTest.text}</div>}</section>
    <section className="admin-section user-admin-section"><div className="admin-section-title"><span className="admin-section-icon"><Users size={16}/></span><div><h3>{t('Workspace users')} <span className="user-count">{users.filter((item) => item.role === 'user').length}</span></h3><p>{t('Create accounts and enable or disable access.')}</p></div><button className="admin-add-user" onClick={() => { setShowAddUser(!showAddUser); setError(''); }}><Plus size={14}/><span>{t('Add user')}</span></button></div>{showAddUser && <form className="add-user-form" onSubmit={addUser}><div className="add-user-fields"><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('Full name')} maxLength={80}/><input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder={t('Email address')} maxLength={254}/><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t('Temporary password (12+ characters)')}/></div><div className="add-user-actions"><span>{t('New accounts are standard users, not admins.') }</span><button type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={14}/> : <Plus size={14}/>} {t('Create account')}</button></div></form>}<div className="admin-user-list">{users.map((account) => <div className="admin-user-row" key={account.id}><span className="user-avatar"><UserRound size={15}/></span><div className="admin-user-name"><b>{account.name}</b><small>{account.email}</small></div><span className={`role-tag ${account.role === 'superuser' ? 'role-admin' : ''}`}>{t(account.role)}</span>{account.role === 'user' ? <button className={`user-toggle ${account.active ? 'user-enabled' : 'user-disabled'}`} onClick={() => toggleUser(account)}>{account.active ? t('Active') : t('Disabled')}</button> : <span className="superuser-lock"><LockKeyhole size={13}/></span>}</div>)}</div></section>
    <section className="admin-section password-section"><button className="password-toggle" onClick={() => { setShowPasswordForm(!showPasswordForm); setError(''); }}><span className="admin-section-icon"><LockKeyhole size={15}/></span><span><b>{t('Change superuser password')}</b><small>{t('Use a unique password of at least 12 characters.')}</small></span><ArrowDownRight size={16}/></button>{showPasswordForm && <form className="password-form" onSubmit={updatePassword}><input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder={t('Current password')}/><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={nextPassword} onChange={(e) => setNextPassword(e.target.value)} placeholder={t('New password (12+ characters)')}/><button className="admin-save" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} {t('Update password')}</button></form>}</section></>}</section></div>;
}
