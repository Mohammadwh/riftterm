import { useState } from 'react'
import { auto } from 'manate/react'
import { Modal } from 'antd'
import message from '../common/message'
import { SettingOutlined, CodeOutlined, DesktopOutlined, KeyOutlined, ToolOutlined, AppstoreOutlined, ControlOutlined, FolderOpenOutlined, CheckCircleFilled, CloseCircleFilled, ThunderboltOutlined, SwapOutlined } from '@ant-design/icons'
import { pageSettings, resolveField, validateValue } from '../setting-panel/page-settings'
import { applySettingsPatch, settingValue } from '../setting-panel/settings-patch'
import { chooseSaveDirectory } from '../../common/choose-save-folder'
import { getClassicTerminalConfig, classicTerminalTheme } from '../../common/rift-classic-terminal'
import { classicOptionKeys, normalizeRiftPreferences, toolbarButtonNames, requiredToolbarButtons } from '../../common/rift-preferences'
import { settingMap, settingCommonId, settingTerminalId, settingPasswordsId, settingShortcutsId } from '../../common/constants'
import { isAIDisabled } from '../../common/ai-feature'
import equal from 'fast-deep-equal'
import './workbench-settings.styl'

const tabs = [
  ['General', SettingOutlined, '#73b6c4'], ['Terminal', CodeOutlined, '#deb765'],
  ['X11', DesktopOutlined, '#8eafdf'], ['SSH', KeyOutlined, '#d7ae50'],
  ['Display', DesktopOutlined, '#8fc0a3'], ['Toolbar', ToolOutlined, '#84b2cc'],
  ['Misc', ControlOutlined, '#87c0c6']
]
const configKeys = [
  'startDirectoryLocal', 'execLinux', 'restoreSessionOnStart', 'initDefaultTabOnStart', 'confirmBeforeExit',
  'fontFamily', 'fontSize', 'cursorStyle', 'cursorBlink', 'terminalType', 'scrollback', 'rightClickBehavior',
  'copyWhenSelect', 'backspaceMode', 'disableConfirmForLargeClipboardContent', 'ctrlOrMetaOpenTerminalLink',
  'showCmdSuggestions', 'saveTerminalLogToFile', 'sessionLogPath', 'addTimeStampToTermLog',
  'sftpPathFollowSsh', 'showHiddenFilesOnSftpStart', 'autoRefreshWhenSwitchToSftp',
  'remoteMonitorBarEnabled', 'sshReadyTimeout', 'keepaliveInterval', 'autoReconnectTerminal',
  'enableGlobalProxy', 'proxy', 'useSystemTitleBar', 'opacity', 'switchTabOnHover',
  'onlyShowTitleInTab', 'disableShortcutBar', 'rendererType', 'screenReaderMode',
  'hideIP', 'disableConnectionHistory', 'disableTransferHistory', 'allowMultiInstance', 'language'
]
const option = value => ({ value, label: value })
const choices = values => values.map(option)
function snapshot (store) {
  const fields = pageSettings()
  const config = Object.fromEntries(configKeys.map(key => [key, settingValue(store.config, key, fields[key])]))
  const classic = getClassicTerminalConfig(store.config)
  if (store.workbenchTerminalStyle === 'classic') config.copyWhenSelect = store.config.copyWhenSelect ?? true
  const prefs = normalizeRiftPreferences(store.workbenchPreferences)
  return {
    config,
    classic: Object.fromEntries(classicOptionKeys.map(key => [key, classic[key]])),
    prefs,
    appearance: store.workbenchAppearance,
    terminalStyle: store.workbenchTerminalStyle,
    logColors: store.workbenchLogColors,
    overview: store.workbenchServerInfo
  }
}
function Group ({ title, children }) {
  return <fieldset className='rift-config-group'><legend>{title}</legend>{children}</fieldset>
}
function Check ({ label, checked, onChange, disabled = false, hint }) {
  return (
    <label className='rift-config-check' title={hint}>
      <input type='checkbox' checked={!!checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  )
}
function Field ({ label, value, onChange, options, type = 'text', min, max, step, disabled = false, browse, placeholder }) {
  return (
    <label className='rift-config-field'>
      <span>{label}</span>
      <span className='rift-config-inputwrap'>
        {options
          ? <select aria-label={label} value={value ?? ''} disabled={disabled} onChange={event => onChange(event.target.value)}>{options.map(item => <option value={item.value} key={item.value}>{item.label}</option>)}</select>
          : <input aria-label={label} type={type} min={min} max={max} step={step} disabled={disabled} value={value ?? ''} placeholder={placeholder} onChange={event => onChange(type === 'number' && event.target.value !== '' ? Number(event.target.value) : event.target.value)} />}
        {browse && <button type='button' disabled={disabled} title={'Choose ' + label} aria-label={'Choose ' + label} onClick={browse}><FolderOpenOutlined /></button>}
      </span>
    </label>
  )
}

export default auto(function WorkbenchSettings ({ store }) {
  const [tab, setTab] = useState('General')
  const [base, setBase] = useState(() => snapshot(store))
  const [draft, setDraft] = useState(() => snapshot(store))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const dirty = !equal(base, draft)
  const change = (key, value) => setDraft(old => ({ ...old, [key]: value }))
  const update = (section, key, value) => setDraft(old => ({ ...old, [section]: { ...old[section], [key]: value } }))
  const check = (key, label, disabled, hint) => <Check label={label} checked={draft.config[key]} onChange={value => update('config', key, value)} disabled={disabled} hint={hint} />
  const prefCheck = (key, label) => <Check label={label} checked={draft.prefs[key]} onChange={value => update('prefs', key, value)} />
  const field = (key, label, extra = {}) => <Field label={label} value={draft.config[key]} onChange={value => update('config', key, value)} {...extra} />
  const selectDir = key => async () => {
    try {
      const value = await chooseSaveDirectory()
      if (value) update('config', key, value)
    } catch (err) { setError(err.message || String(err)) }
  }
  const terminalSection = draft.terminalStyle === 'classic' ? 'classic' : 'config'
  const termField = (key, label, extra = {}) => <Field label={label} value={draft[terminalSection][key]} onChange={value => update(terminalSection, key, value)} {...extra} />
  const termCheck = (key, label) => <Check label={label} checked={draft[terminalSection][key]} onChange={value => update(terminalSection, key, value)} />
  const launch = (target, id) => {
    if (dirty || saving) { setError('Apply or cancel your changes before opening another settings window.'); return }
    store.workbenchSettingsOpen = false
    if (target === settingMap.setting && id === settingPasswordsId) store.riftPasswordManagerOpen = true
    else if (target === settingMap.terminalThemes) {
      store.handleChangeSettingTab(target)
      store.openSettingModal()
    } else if (target === settingMap.setting && id === 'setting-sync') store.openSettingSync()
    else if (target === settingMap.setting && id) {
      store.settingTab = target
      store.setSettingItem({ id, title: 'Settings' })
      store.openSettingModal()
      store.settingMobileView = 'content'
    } else {
      store.handleChangeSettingTab(target)
      store.openSettingModal()
    }
  }
  const close = () => { if (!saving) store.workbenchSettingsOpen = false }
  const apply = async exit => {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const fields = pageSettings()
      const patch = {}
      for (const key of configKeys) {
        if (equal(base.config[key], draft.config[key])) continue
        if (!fields[key]) throw new Error('Unsupported setting: ' + key)
        validateValue(key, draft.config[key], resolveField(fields[key]))
        if (key === 'opacity' && draft.config[key] < 0.2) throw new Error('Window opacity must be at least 0.2.')
        patch[key] = draft.config[key]
      }
      const classicOverrides = { ...draft.prefs.classicOverrides }
      for (const key of classicOptionKeys) {
        if (equal(base.classic[key], draft.classic[key])) continue
        if (key === 'fontFamily' && !draft.classic[key].trim()) throw new Error('Enter a terminal font family.')
        if (key === 'fontSize' && (!Number.isFinite(draft.classic[key]) || draft.classic[key] < 5 || draft.classic[key] > 48)) throw new Error('Classic terminal font size must be between 5 and 48.')
        classicOverrides[key] = draft.classic[key]
      }
      const nextPrefs = normalizeRiftPreferences({ ...draft.prefs, classicOverrides })
      await applySettingsPatch(store, patch)
      if (!equal(base.prefs, nextPrefs)) store.setRiftPreferences(nextPrefs)
      if (base.appearance !== draft.appearance) store.setWorkbenchAppearance(draft.appearance)
      if (base.terminalStyle !== draft.terminalStyle) store.setWorkbenchTerminalStyle(draft.terminalStyle)
      if (base.logColors !== draft.logColors) store.setWorkbenchLogColors(draft.logColors)
      if (base.overview !== draft.overview) store.setWorkbenchServerInfo(draft.overview)
      store.triggerResize()
      const next = snapshot(store)
      setBase(next)
      setDraft(next)
      if (exit) store.workbenchSettingsOpen = false
      else message.success('Configuration applied')
    } catch (err) {
      setError(err.message || String(err))
    } finally { setSaving(false) }
  }
  const link = (Icon, label, target, id) => <button type='button' className='rift-config-tool' onClick={() => launch(target, id)}><Icon />{label}</button>
  const renderPage = () => {
    if (tab === 'General') {
      return (
        <>
          <Group title='Local terminal and directories'>
            {field('startDirectoryLocal', 'Local start directory', { browse: selectDir('startDirectoryLocal'), placeholder: 'Home directory' })}
            {field('execLinux', 'Default Linux shell', { placeholder: 'bash' })}
            <p>RiftTerm uses your native Linux home directory, installed shells and system file associations.</p>
          </Group>
          <Group title='Session and account management'>
            <div className='rift-config-tools'>
              {link(KeyOutlined, 'Password management', settingMap.setting, settingPasswordsId)}
              {link(ThunderboltOutlined, 'Keyboard shortcuts', settingMap.setting, settingShortcutsId)}
              {link(FolderOpenOutlined, 'Manage saved sessions', settingMap.bookmarks)}
              {link(SwapOutlined, 'Synchronization and backup', settingMap.setting, 'setting-sync')}
            </div>
          </Group>
          <Group title='Startup and exit'>
            {check('restoreSessionOnStart', 'Restore sessions on startup')}
            {check('initDefaultTabOnStart', 'Open a local terminal on startup', draft.config.restoreSessionOnStart)}
            {check('confirmBeforeExit', 'Confirm before exiting RiftTerm')}
          </Group>
        </>
      )
    }
    if (tab === 'Terminal') {
      return (
        <>
          <Group title='Terminal appearance'>
            <Field label='Color scheme' value={draft.terminalStyle} onChange={v => change('terminalStyle', v)} options={[{ value: 'classic', label: 'RiftTerm Classic (black)' }, { value: 'configured', label: 'Configured theme' }]} />
            <div className='rift-terminal-preview' style={{ background: draft.terminalStyle === 'classic' ? classicTerminalTheme.background : '#20242a', fontFamily: draft[terminalSection].fontFamily, fontSize: Math.min(20, Number(draft[terminalSection].fontSize) || 13) }}>
              <span style={{ color: '#87ca92' }}>user@server</span><span style={{ color: '#8eb8e6' }}> :~</span>$ ls<br />
              <span style={{ color: '#8eb8e6' }}>projects</span>  <span style={{ color: '#87ca92' }}>start.sh</span>  config.yml<br />
              <span style={{ color: '#e5c565' }}>WARNING</span> <span>Example log message</span>
              <span className='rift-preview-cursor'> ▊</span>
            </div>
            {termField('fontFamily', 'Font family')}
            {termField('fontSize', 'Font size', { type: 'number', min: 5, max: 48 })}
            {termField('cursorStyle', 'Cursor shape', { options: choices(['block', 'underline', 'bar']) })}
            {termCheck('cursorBlink', 'Blinking cursor')}
            {link(AppstoreOutlined, 'Customize terminal colors', settingMap.terminalThemes)}
          </Group>
          <Group title='Keyboard and mouse'>
            {field('rightClickBehavior', 'Right-click action', { options: [{ value: 'context', label: 'Context menu' }, { value: 'paste', label: 'Paste clipboard' }, { value: 'passthrough', label: 'Send to terminal' }] })}
            {check('copyWhenSelect', 'Copy selected text automatically')}
            {field('backspaceMode', 'Backspace sends', { options: choices(['^?', '^H']) })}
            <Check label='Warn before pasting large clipboard contents' checked={!draft.config.disableConfirmForLargeClipboardContent} onChange={v => update('config', 'disableConfirmForLargeClipboardContent', !v)} />
            {check('ctrlOrMetaOpenTerminalLink', 'Require Ctrl / Meta to open links')}
          </Group>
          <Group title='Terminal behavior and logging'>
            {field('terminalType', 'Default terminal type')}
            {field('scrollback', 'Scrollback lines', { type: 'number', min: 1000, max: 10000000, step: 200 })}
            <Check label='Automatic log highlighting (new terminals)' checked={draft.logColors} onChange={v => change('logColors', v)} />
            {check('showCmdSuggestions', 'Show command suggestions')}
            {check('saveTerminalLogToFile', 'Save terminal output to file')}
            {field('sessionLogPath', 'Log directory', { browse: selectDir('sessionLogPath'), placeholder: 'Default log directory' })}
            {check('addTimeStampToTermLog', 'Include timestamps in terminal logs')}
          </Group>
        </>
      )
    }
    if (tab === 'X11') {
      return (
        <Group title='X11 forwarding'>
          {prefCheck('sshDefaultX11', 'Enable X11 forwarding by default for new SSH sessions')}
          <p>RiftTerm forwards X11 over SSH to the local X server. Linux X11 and XWayland are supported by the existing connection engine; a local display and xauth are required.</p>
          <p className='rift-config-note'>There is no bundled X server. The Windows-specific MobaXterm X server engine, display offset and Xorg controls do not apply here. Individual sessions can override X11 forwarding in Advanced SSH settings.</p>
        </Group>
      )
    }
    if (tab === 'SSH') {
      return (
        <>
          <Group title='SSH-browser settings'>
            {prefCheck('sshDefaultSftp', 'Enable graphical SSH browser for new SSH sessions')}
            {prefCheck('sshAutoBrowser', 'Automatically switch to SSH browser after login')}
            {check('sftpPathFollowSsh', 'Follow terminal folder in new sessions')}
            {check('showHiddenFilesOnSftpStart', 'Show hidden files by default')}
            {check('autoRefreshWhenSwitchToSftp', 'Refresh file list when switching to SFTP')}
            {check('remoteMonitorBarEnabled', 'Remote monitoring')}
            <Check label='Display server information after SSH connection' checked={draft.overview} onChange={v => change('overview', v)} />
          </Group>
          <Group title='SSH connection settings'>
            <Field label='Default login name' value={draft.prefs.sshDefaultUser} onChange={v => update('prefs', 'sshDefaultUser', v)} placeholder='Session default' />
            {field('sshReadyTimeout', 'Connection timeout (ms)', { type: 'number', min: 100, step: 1000 })}
            {field('keepaliveInterval', 'Keepalive interval (ms, 0 = off)', { type: 'number', min: 0, max: 20000000, step: 1000 })}
            {check('autoReconnectTerminal', 'Automatically reconnect disconnected terminals')}
            <p>Host identity checks are preserved. Private keys, SSH agent and jump hosts can be configured per session.</p>
          </Group>
          <Group title='Network'>
            {check('enableGlobalProxy', 'Use global proxy')}
            {field('proxy', 'Proxy URL', { disabled: !draft.config.enableGlobalProxy, placeholder: 'socks5://127.0.0.1:1080' })}
          </Group>
        </>
      )
    }
    if (tab === 'Display') {
      return (
        <>
          <Group title='Window appearance'>
            <Field label='Application skin' value={draft.appearance} onChange={v => change('appearance', v)} options={[{ value: 'dark', label: 'Classic Dark' }, { value: 'light', label: 'Classic Light' }]} />
            {field('opacity', 'Window opacity', { type: 'number', min: 0.2, max: 1, step: 0.05 })}
            {check('useSystemTitleBar', 'Use native window title bar (restart required)')}
            {field('rendererType', 'Terminal rendering engine', { options: [{ value: 'dom', label: 'DOM (compatibility)' }, { value: 'webGL', label: 'WebGL (GPU)' }] })}
            {check('screenReaderMode', 'Screen reader mode')}
          </Group>
          <Group title='Tabs and navigation'>
            {prefCheck('showTabNumbers', 'Show tab numbers')}
            {check('onlyShowTitleInTab', 'Show only session titles on tabs')}
            {check('switchTabOnHover', 'Switch tabs on hover')}
            {check('disableShortcutBar', 'Hide terminal shortcut bar')}
          </Group>
        </>
      )
    }
    if (tab === 'Toolbar') {
      return (
        <>
          <Group title='Toolbar appearance'>
            {prefCheck('toolbarLabels', 'Show button captions')}
            {prefCheck('toolbarCompact', 'Use small toolbar icons')}
          </Group>
          <Group title='Toolbar buttons'>
            <p>Choose the commands shown in the main toolbar. Session and Settings always remain available.</p>
            <div className='rift-toolbar-checks'>
              {toolbarButtonNames.map(name => <Check key={name} label={name} checked={!draft.prefs.hiddenToolbar.includes(name)} disabled={requiredToolbarButtons.includes(name)} onChange={v => update('prefs', 'hiddenToolbar', v ? draft.prefs.hiddenToolbar.filter(item => item !== name) : [...draft.prefs.hiddenToolbar, name])} />)}
            </div>
            <button type='button' className='rift-config-tool' onClick={() => update('prefs', 'hiddenToolbar', [])}>Show all buttons</button>
          </Group>
        </>
      )
    }
    return (
      <>
        <Group title='Privacy and application behavior'>
          {check('hideIP', 'Hide IP addresses in session titles')}
          {check('disableConnectionHistory', 'Disable connection history (clears existing history on Apply)')}
          {check('disableTransferHistory', 'Disable transfer history')}
          <p>RiftTerm uses one process per vault profile to protect concurrent credential writes.</p>
          {field('language', 'Interface language', { options: (window.et.langs || []).map(({ id, name }) => ({ value: id, label: name })) })}
        </Group>
        <Group title='Advanced configuration'>
          <p>The existing full settings and specialized editors remain available. Changes there are applied directly.</p>
          <div className='rift-config-tools'>
            {link(SettingOutlined, 'All general settings / JSON', settingMap.setting, settingCommonId)}
            {link(CodeOutlined, 'All terminal settings / keywords', settingMap.setting, settingTerminalId)}
            {link(ThunderboltOutlined, 'Quick commands', settingMap.quickCommands)}
            {link(AppstoreOutlined, 'Authentication profiles', settingMap.profiles)}
            {link(ControlOutlined, 'Triggers and watchers', settingMap.triggers)}
            {link(AppstoreOutlined, 'Widgets', settingMap.widgets)}
            {!isAIDisabled() && link(ControlOutlined, 'AI configurations', settingMap.aiConfigs)}
          </div>
        </Group>
      </>
    )
  }
  return (
    <Modal open title={<span className='rift-config-title'><img src='images/riftterm.png' alt='' /> RiftTerm Configuration</span>} width={790} footer={null} onCancel={close} maskClosable={false} keyboard={!saving} className={'rift-configuration rift-config-' + store.workbenchAppearance} centered>
      <div className='rift-config-tabs' role='tablist' aria-label='Configuration categories'>
        {tabs.map(([name, Icon, color]) => <button type='button' role='tab' aria-selected={tab === name} key={name} onClick={() => setTab(name)}><Icon style={{ color }} />{name}</button>)}
      </div>
      <div className='rift-config-content' role='tabpanel' aria-label={tab} key={tab}>{renderPage()}</div>
      {error && <div role='alert' className='rift-config-error'>{error}</div>}
      <div className='rift-config-footer'>
        <span className='rift-config-state'>{dirty ? 'Unsaved changes' : 'Configuration saved'}</span>
        <button type='button' onClick={() => apply(true)} disabled={saving} className='rift-config-ok'><CheckCircleFilled /> OK</button>
        <button type='button' onClick={() => apply(false)} disabled={saving || !dirty}>Apply</button>
        <button type='button' onClick={close} disabled={saving}><CloseCircleFilled /> Cancel</button>
      </div>
    </Modal>
  )
})
