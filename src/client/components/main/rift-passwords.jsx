import { useEffect, useState } from 'react'
import { auto } from 'manate/react'
import { Modal, Input, Button } from 'antd'
import { KeyOutlined, LockOutlined, UnlockOutlined, ImportOutlined, ExportOutlined, EditOutlined, DeleteOutlined, CopyOutlined, EyeOutlined } from '@ant-design/icons'
import { currentPasswordOffer, subscribePasswordOffers, settlePasswordOffer } from '../../common/bookmark-password'
import { savedPasswords, changeStoredPassword, previewPasswordImport, exportSessions, prepareSessionImport, sessionIdsInFolder } from '../../common/rift-backup'
import { bookmarkUpload } from '../tree-list/bookmark-upload'
import { copy as copyToClipboard } from '../../common/clipboard'
import message from '../common/message'
import './rift-passwords.styl'

const invoke = (name, ...args) => window.pre.runGlobalAsync(name, ...args)
const keyFor = row => JSON.stringify([row.collection, row.id, row.index])
const passwordField = (label, value, setValue) => (
  <label className='rift-secret-field'>
    <span>{label}</span>
    <Input.Password aria-label={label} autoComplete='off' visibilityToggle={false} value={value} onChange={event => setValue(event.target.value)} />
  </label>
)
const modalProps = { centered: true, maskClosable: false, className: 'rift-secrets-dialog' }

export function RiftPasswordOffer () {
  const [offer, setOffer] = useState(currentPasswordOffer)
  useEffect(() => subscribePasswordOffers(setOffer), [])
  if (!offer) return null
  const settle = decision => {
    try {
      const result = settlePasswordOffer(decision)
      if (decision && !result) message.warning('The original session changed or closed. The password was not saved.')
      else if (decision === true) message.success('Password saved in your encrypted profile.')
    } catch { message.error('Could not save this password.') }
  }
  return (
    <Modal {...modalProps} open title='Save password?' width={470} onCancel={() => settle(false)} footer={null} className='rift-secrets-dialog rift-password-offer'>
      <div className='rift-secret-heading'><KeyOutlined /><div><strong>SSH authentication succeeded</strong><p>{offer.username}@{offer.host}</p></div></div>
      <p>{offer.unsaved ? 'Save this connection and its password as a session?' : 'Save this password for future connections to this session?'}</p>
      <p className='text-dark'>Saved credentials are encrypted with your master-password-protected vault. Choose No to use the password for this connection only.</p>
      <div className='rift-secret-actions'>
        <Button type='primary' onClick={() => settle(true)}>Save password</Button>
        <Button onClick={() => settle(false)}>No, do not save</Button>
        {!offer.unsaved && <Button onClick={() => settle('never')}>Never for this session</Button>}
      </div>
    </Modal>
  )
}

export default auto(function RiftPasswordManager ({ store }) {
  const [master, setMaster] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [revealed, setRevealed] = useState('')
  const [reauth, setReauth] = useState(null)
  const [actionPassword, setActionPassword] = useState('')
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState('')
  const [changing, setChanging] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const close = () => { if (!busy) store.riftPasswordManagerOpen = false }
  const lock = () => { setUnlocked(false); setMaster(''); setRevealed(''); setReauth(null); setActionPassword(''); setEditing(null); setDraft(''); setChanging(false); setCurrent(''); setNext(''); setConfirmation(''); setError('') }
  const verify = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      if (!await invoke('riftVerifyMaster', master)) throw new Error('Verification failed.')
      setUnlocked(true)
    } catch { setError('Incorrect master password or vault unavailable.') } finally { setMaster(''); setBusy(false) }
  }
  const changeMaster = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      await invoke('riftChangeMaster', current, next, confirmation)
      lock()
      message.success('Master password changed. Unlock the password manager again.')
    } catch (err) { setError(err.message || 'Could not change master password.') } finally { setCurrent(''); setNext(''); setConfirmation(''); setBusy(false) }
  }
  useEffect(() => {
    if (!unlocked) return
    let timer
    const reset = () => { clearTimeout(timer); timer = setTimeout(lock, 5 * 60 * 1000) }
    reset()
    window.addEventListener('pointerdown', reset)
    window.addEventListener('keydown', reset)
    return () => { clearTimeout(timer); window.removeEventListener('pointerdown', reset); window.removeEventListener('keydown', reset) }
  }, [unlocked])
  const rows = unlocked ? savedPasswords(store) : []
  const visible = rows.filter(row => [row.title, row.host, row.username, row.collection].join(' ').toLowerCase().includes(query.toLowerCase()))
  const remove = row => Modal.confirm({
    title: 'Remove saved password?',
    content: 'The saved session remains available. You will be asked for its password on the next connection.',
    okText: 'Remove',
    okButtonProps: { danger: true },
    onOk: () => { if (!changeStoredPassword(store, row, '')) message.error('The saved connection changed.'); setRevealed('') }
  })
  const authorizeAction = async () => {
    if (busy || !reauth) return
    setBusy(true); setError('')
    try {
      if (!await invoke('riftVerifyMaster', actionPassword)) throw new Error('Verification failed.')
      const row = savedPasswords(store).find(item => keyFor(item) === reauth.key && item.identity === reauth.identity)
      if (!row) throw new Error('The saved connection changed.')
      if (reauth.action === 'show') setRevealed(reauth.key)
      else if (reauth.action === 'copy') { copyToClipboard(row.password); setRevealed('') }
      setReauth(null)
    } catch { setError('Incorrect master password or the saved connection changed.') } finally { setActionPassword(''); setBusy(false) }
  }
  const requestAction = (row, action) => {
    setRevealed('')
    setEditing(null); setChanging(false)
    setReauth({ key: keyFor(row), identity: row.identity, action })
    setActionPassword('')
    setError('')
  }
  const saveEdit = () => {
    if (!draft || !editing) return
    if (!changeStoredPassword(store, editing, draft)) { setError('The saved connection changed.'); return }
    setEditing(null); setDraft(''); setRevealed('')
  }
  const transfer = mode => { setRevealed(''); setReauth(null); setActionPassword(''); setEditing(null); setDraft(''); store.riftTransferRequest = { kind: 'passwords', mode } }
  return (
    <Modal {...modalProps} open title='RiftTerm passwords management' width={820} onCancel={close} footer={null}>
      {!unlocked
        ? (
          <form onSubmit={event => { event.preventDefault(); verify() }}>
            <div className='rift-secret-heading'><LockOutlined /><div><strong>Unlock password management</strong><p>Enter your master password to manage stored credentials.</p></div></div>
            {passwordField('Master password', master, setMaster)}
            {error && <div role='alert' className='rift-secret-error'>{error}</div>}
            <div className='rift-secret-actions'><Button type='primary' htmlType='submit' disabled={!master} loading={busy}>Unlock</Button><Button onClick={close}>Cancel</Button></div>
          </form>
          )
        : (
          <>
            <div className='rift-secret-toolbar'>
              <Button icon={<ImportOutlined />} onClick={() => transfer('import')}>Import passwords</Button>
              <Button icon={<ExportOutlined />} onClick={() => transfer('export')}>Export passwords</Button>
              <Button icon={<KeyOutlined />} onClick={() => { setChanging(!changing); setEditing(null); setRevealed(''); setReauth(null); setActionPassword('') }}>Change master password</Button>
              <Button icon={<LockOutlined />} onClick={lock}>Lock manager</Button>
            </div>
            <Input aria-label='Search passwords' placeholder='Search session, username or host…' value={query} onChange={event => setQuery(event.target.value)} />
            <div className='rift-password-table'>
              <table>
                <thead><tr><th>Session / profile</th><th>Username</th><th>Password</th><th>Actions</th></tr></thead>
                <tbody>
                  {visible.map(row => {
                    const key = keyFor(row)
                    return (
                      <tr key={key}>
                        <td><strong>{row.title}</strong><small>{row.host}{row.index >= 0 ? ' · Gateway ' + (row.index + 1) : ''} · {row.collection}</small></td>
                        <td>{row.username || '—'}</td>
                        <td className='rift-password-value'>{revealed === key ? row.password : '••••••••'}</td>
                        <td className='rift-row-actions'>
                          <Button type='text' size='small' icon={<EyeOutlined />} title='Show / hide password' onClick={() => revealed === key ? setRevealed('') : requestAction(row, 'show')} />
                          <Button type='text' size='small' icon={<CopyOutlined />} title='Copy password' onClick={() => requestAction(row, 'copy')} />
                          <Button type='text' size='small' icon={<EditOutlined />} title='Edit password' onClick={() => { setEditing(row); setDraft(''); setRevealed(''); setChanging(false); setReauth(null); setActionPassword('') }} />
                          <Button type='text' size='small' danger icon={<DeleteOutlined />} title='Remove password' onClick={() => remove(row)} />
                        </td>
                      </tr>
                    )
                  })}
                  {!visible.length && <tr><td colSpan={4}>No matching saved passwords.</td></tr>}
                </tbody>
              </table>
            </div>
            {reauth && (
              <form className='rift-secret-editor' onSubmit={event => { event.preventDefault(); authorizeAction() }}>
                <strong>{reauth.action === 'show' ? 'Reveal password' : 'Copy password'} — verify master password</strong>
                {passwordField('Verify master password', actionPassword, setActionPassword)}
                <div className='rift-secret-actions'><Button onClick={() => { setReauth(null); setActionPassword(''); setError('') }}>Cancel</Button><Button type='primary' htmlType='submit' loading={busy} disabled={!actionPassword}>Verify</Button></div>
              </form>
            )}
            {editing && (
              <div className='rift-secret-editor'>
                <strong>Edit password — {editing.title}</strong>
                {passwordField('New connection password', draft, setDraft)}
                <div className='rift-secret-actions'><Button onClick={() => { setEditing(null); setDraft('') }}>Cancel</Button><Button type='primary' disabled={!draft} onClick={saveEdit}>Save</Button></div>
              </div>
            )}
            {changing && (
              <div className='rift-secret-editor'>
                <strong>Change master password</strong>
                {passwordField('Current master password', current, setCurrent)}
                {passwordField('New master password (12+ characters)', next, setNext)}
                {passwordField('Confirm new master password', confirmation, setConfirmation)}
                <div className='rift-secret-actions'><Button onClick={() => { setChanging(false); setCurrent(''); setNext(''); setConfirmation('') }}>Cancel</Button><Button type='primary' loading={busy} disabled={!current || next.length < 12 || next !== confirmation} onClick={changeMaster}>Change password</Button></div>
              </div>
            )}
            {error && <div role='alert' className='rift-secret-error'>{error}</div>}
            <div className='rift-secret-actions'><span className='rift-secret-status'><UnlockOutlined /> {rows.length} saved credential(s) · encrypted at rest</span><Button onClick={close}>Close</Button></div>
          </>
          )}
    </Modal>
  )
})

export const RiftBackupDialog = auto(function RiftBackupDialog ({ store, request }) {
  const { kind, mode } = request
  const exporting = mode === 'export'
  const [master, setMaster] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [includePasswords, setIncludePasswords] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const close = () => { if (!busy) store.riftTransferRequest = null }
  const count = kind === 'passwords' ? savedPasswords(store).length : (request.ids || (request.folderId ? sessionIdsInFolder(store.bookmarkGroups, request.folderId) : store.bookmarks.map(b => b.id))).length
  const run = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      if (exporting) {
        const payload = kind === 'passwords' ? { version: 1, passwords: savedPasswords(store) } : exportSessions(store, request, includePasswords)
        const result = await invoke('riftExportBackup', kind, JSON.parse(JSON.stringify(payload)), master, password, confirmation)
        if (result?.ok) { store.riftTransferRequest = null; message.success('Encrypted backup exported.') }
      } else {
        const result = await invoke('riftImportBackup', kind, master, password)
        if (result?.ok) {
          if (kind === 'passwords') setPreview(previewPasswordImport(store, result.payload))
          else setPreview(prepareSessionImport(result.payload))
        }
      }
    } catch (err) { setError(err.message || 'Backup operation failed.') } finally { setMaster(''); setPassword(''); setConfirmation(''); setBusy(false) }
  }
  const commit = async () => {
    setBusy(true); setError('')
    try {
      if (kind === 'passwords') {
        let saved = 0
        for (const row of preview.matches) if (changeStoredPassword(store, row, row.password)) saved++
        message.success(saved + ' matching credentials imported.')
      } else {
        const existing = new Set(store.bookmarks.map(b => b.id))
        const records = preview.bookmarks.filter(b => !existing.has(b.id))
        const ids = new Set(records.map(b => b.id))
        let groups = preview.bookmarkGroups.map(g => ({ ...g, bookmarkIds: (g.bookmarkIds || []).filter(id => ids.has(id)) }))
        if (request.folderId) {
          const folder = store.bookmarkGroups.find(g => g.id === request.folderId)
          if (!folder) throw new Error('The selected folder no longer exists.')
          // Imported sessions are assigned to the chosen folder, without
          // replacing existing sessions or reparenting existing folders.
          groups = [{ id: folder.id, title: folder.title, bookmarkIds: records.map(b => b.id), bookmarkGroupIds: [] }]
        }
        const result = await bookmarkUpload({ fileContent: JSON.stringify({ bookmarks: records, bookmarkGroups: groups }) })
        if (!result?.ok) throw new Error('Session import was not completed.')
        message.success(records.length + ' sessions imported. Existing IDs were preserved.')
      }
      store.riftTransferRequest = null
    } catch (err) { setError(err.message || 'Import failed.') } finally { setBusy(false) }
  }
  return (
    <Modal {...modalProps} zIndex={1200} open title={(exporting ? 'Export ' : 'Import ') + kind} width={525} onCancel={close} footer={null}>
      {!preview
        ? (
          <form onSubmit={event => { event.preventDefault(); run() }}>
            <div className='rift-secret-heading'><LockOutlined /><div><strong>{exporting ? 'Create encrypted backup' : 'Open encrypted backup'}</strong><p>{kind === 'passwords' ? '.riftpass' : '.riftsessions'} · AES-256-GCM</p></div></div>
            {exporting && <p>{count} {kind} selected for export.</p>}
            {kind === 'sessions' && exporting && <label className='rift-secret-option'><input type='checkbox' checked={includePasswords} onChange={event => setIncludePasswords(event.target.checked)} /> Include stored credentials in this encrypted file</label>}
            {passwordField('Current master password', master, setMaster)}
            {passwordField(exporting ? 'Backup password (12+ characters)' : 'Backup password', password, setPassword)}
            {exporting && passwordField('Confirm backup password', confirmation, setConfirmation)}
            <p className='text-dark'>The backup password protects the file independently. {kind === 'passwords' ? 'Import the matching sessions or profiles first when moving to another computer.' : 'Sessions are not connected automatically after import.'}</p>
            <div className='rift-secret-actions'><Button onClick={close} disabled={busy}>Cancel</Button><Button type='primary' htmlType='submit' loading={busy} disabled={!master || !password || (exporting && (password.length < 12 || password !== confirmation))}>{exporting ? 'Export encrypted file' : 'Choose backup file'}</Button></div>
          </form>
          )
        : (
          <>
            <h3>Confirm import</h3>
            {kind === 'passwords'
              ? <p>{preview.matches.length} matching credentials will be added or replaced. {preview.skipped} unmatched credentials will be skipped. Existing connection settings are not changed.</p>
              : <p>{preview.bookmarks.length} sessions in this file. Sessions with existing IDs are skipped. {request.folderId ? 'New sessions are imported into the selected folder.' : 'Folder memberships are restored.'} Review imported commands and connection settings before connecting.</p>}
            <div className='rift-secret-actions'><Button onClick={close} disabled={busy}>Cancel</Button><Button type='primary' loading={busy} onClick={commit}>Import</Button></div>
          </>
          )}
      {error && <div role='alert' className='rift-secret-error'>{error}</div>}
    </Modal>
  )
})
