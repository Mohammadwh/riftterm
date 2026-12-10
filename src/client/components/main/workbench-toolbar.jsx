import { useState } from 'react'
import { auto } from 'manate/react'
import { Dropdown } from 'antd'
import { PlusCircleFilled, CodeOutlined, StarFilled, AppstoreOutlined, SettingFilled, QuestionCircleFilled, HistoryOutlined, DesktopOutlined, ImportOutlined, BarChartOutlined, SearchOutlined, ApiOutlined, SwapOutlined, ThunderboltOutlined, BulbOutlined, InfoCircleOutlined } from '@ant-design/icons'
import WorkbenchTunnels from './workbench-tunnels'
import { WorkbenchTransfers, WorkbenchMultiExec } from './workbench-tools'
import { isRemoteShellTab } from '../remote-monitor/visibility'
import './workbench.styl'

export default auto(function WorkbenchToolbar ({ store }) {
  const [dialog, setDialog] = useState('')
  const prefs = store.workbenchPreferences
  const showButton = name => !prefs.hiddenToolbar.includes(name)
  const activeTab = store.tabs.find(tab => tab.id === store.activeTabId)
  const monitorAvailable = isRemoteShellTab(activeTab)
  const monitorOn = monitorAvailable && !!store.config.remoteMonitorBarEnabled
  const toggleMonitor = () => {
    if (!monitorAvailable) return
    store.updateConfig({ remoteMonitorBarEnabled: !store.config.remoteMonitorBarEnabled })
    store.triggerResize()
  }
  const showSessions = (tab = 'bookmarks') => store.handleSidebarPanelTab(tab)
  const local = () => store.addTab()
  const newSession = () => store.onNewSsh()
  const toggleTheme = () => store.setWorkbenchAppearance(store.workbenchAppearance === 'dark' ? 'light' : 'dark')
  const splitItems = [
    { key: 'c1', label: 'Single terminal' },
    { key: 'c2', label: 'Two terminals side by side' },
    { key: 'r2', label: 'Two terminals stacked' },
    { key: 'c2x2', label: 'Four terminals' }
  ]
  const menuItem = (key, label, onClick) => ({ key, label, onClick })
  const menus = [
    ['Terminal', [
      menuItem('local', 'Start local terminal', local),
      menuItem('find', 'Find in terminal', () => store.toggleTerminalSearch()),
      { type: 'divider' },
      { ...menuItem('classic', 'Classic Terminal', () => store.setWorkbenchTerminalStyle('classic')), icon: store.workbenchTerminalStyle === 'classic' ? <span>✓</span> : undefined },
      { ...menuItem('configured', 'Use configured terminal colors', () => store.setWorkbenchTerminalStyle('configured')), icon: store.workbenchTerminalStyle === 'configured' ? <span>✓</span> : undefined },
      { ...menuItem('logcolors', 'Automatic log highlights (new sessions)', () => store.setWorkbenchLogColors(!store.workbenchLogColors)), icon: store.workbenchLogColors ? <span>✓</span> : undefined }
    ]],
    ['Sessions', [menuItem('new', 'New remote session', newSession), menuItem('saved', 'Saved sessions', () => showSessions()), menuItem('history', 'Recent sessions', () => showSessions('history')), { type: 'divider' }, menuItem('importSessions', 'Import sessions…', () => { store.riftTransferRequest = { kind: 'sessions', mode: 'import' } }), menuItem('exportSessions', 'Export sessions…', () => { store.riftTransferRequest = { kind: 'sessions', mode: 'export' } }), menuItem('ssh', 'Import SSH config', () => { store.showSshConfigModal = true })]],
    ['View', [...splitItems.map(item => ({ ...item, onClick: () => store.setLayout(item.key) })), { type: 'divider' }, menuItem('dark', 'Dark appearance', () => store.setWorkbenchAppearance('dark')), menuItem('light', 'Light appearance', () => store.setWorkbenchAppearance('light'))]],
    ['Tools', [menuItem('tunnels', 'SSH tunnel manager', () => setDialog('tunnels')), menuItem('multiexec', 'MultiExec', () => setDialog('multi')), menuItem('transfers', 'File transfers', () => setDialog('transfers')), menuItem('commands', 'Quick commands', () => store.toggleQuickCommandsPanel()), { ...menuItem('monitor', monitorOn ? 'Hide resource monitor' : 'Show resource monitor', toggleMonitor), disabled: !monitorAvailable }, { ...menuItem('overview', 'Show / hide server overview', () => store.setWorkbenchServerInfo(!store.workbenchServerInfo)), disabled: !monitorAvailable }, { ...menuItem('details', 'Detailed server information', () => store.toggleInfoPanel()), disabled: !monitorAvailable }]],
    ['Settings', [menuItem('settings', 'Configuration', () => store.openSetting()), menuItem('passwords', 'Password management…', () => { store.riftPasswordManagerOpen = true }), menuItem('appearance', 'Switch light/dark appearance', toggleTheme), menuItem('theme', 'Terminal colors', () => store.openTerminalThemes())]],
    ['Help', [menuItem('about', 'About RiftTerm', () => store.openAbout())]]
  ]
  const actions = [
    { label: 'Session', icon: PlusCircleFilled, color: '#269452', action: newSession },
    { label: 'Terminal', icon: CodeOutlined, color: '#536f87', action: local, disabled: !store.hasNodePty },
    { label: 'Sessions', icon: StarFilled, color: '#d8a31a', action: () => showSessions() },
    { label: 'History', icon: HistoryOutlined, color: '#327ac0', action: () => showSessions('history') },
    { label: 'Import', icon: ImportOutlined, color: '#337bb5', action: () => { store.riftTransferRequest = { kind: 'sessions', mode: 'import' } } },
    { label: 'View', icon: DesktopOutlined, color: '#398c80', action: () => store.setLayout('c1') },
    { label: 'MultiExec', icon: ThunderboltOutlined, color: '#c6953c', action: () => setDialog('multi') },
    { label: 'Tunneling', icon: ApiOutlined, color: '#4c91c8', action: () => setDialog('tunnels') },
    { label: 'Transfers', icon: SwapOutlined, color: '#398c80', action: () => setDialog('transfers') },
    { label: 'Commands', icon: CodeOutlined, color: '#927cc3', action: () => store.toggleQuickCommandsPanel() },
    { label: 'Info', icon: InfoCircleOutlined, color: '#5d9bbd', action: () => store.setWorkbenchServerInfo(!store.workbenchServerInfo), disabled: !monitorAvailable, pressed: monitorAvailable && store.workbenchServerInfo },
    { label: 'Monitor', icon: BarChartOutlined, color: '#378763', action: toggleMonitor, disabled: !monitorAvailable, pressed: monitorOn },
    { label: 'Find', icon: SearchOutlined, color: '#738ba2', action: () => store.toggleTerminalSearch(), disabled: !activeTab },
    { label: 'Theme', icon: BulbOutlined, color: '#d3aa50', action: toggleTheme },
    { label: 'Settings', icon: SettingFilled, color: '#5286c5', action: () => store.openSetting() },
    { label: 'Help', icon: QuestionCircleFilled, color: '#2c85c4', action: () => store.openAbout() }
  ]
  function renderAction ({ label, icon: Icon, action, disabled, color, pressed }) {
    if (!showButton(label)) return null
    return <button type='button' key={label} title={label} onClick={action} disabled={disabled} aria-pressed={pressed}><Icon style={{ color }} aria-hidden='true' /><span>{label}</span></button>
  }
  return (
    <>
      <header className='wb-chrome'>
        <nav className='wb-menubar' aria-label='Application menu'>
          {menus.map(([label, items]) => (
            <Dropdown key={label} menu={{ items }} trigger={['click']}><button type='button'>{label}</button></Dropdown>
          ))}
        </nav>
        <nav className={'workbench-toolbar' + (prefs.toolbarCompact ? ' rift-toolbar-compact' : '') + (!prefs.toolbarLabels ? ' rift-toolbar-no-labels' : '')} aria-label='Workbench tools'>
          {actions.slice(0, 6).map(renderAction)}
          {showButton('Split') && (
            <Dropdown menu={{ items: splitItems, onClick: ({ key }) => store.setLayout(key) }} trigger={['click']}>
              <button type='button' title='Split terminal layout'><AppstoreOutlined style={{ color: '#327ac0' }} /><span>Split</span></button>
            </Dropdown>
          )}
          <div className='wb-ribbon-divider' />
          {actions.slice(6).map(renderAction)}
          <span className='workbench-wordmark'><img src='images/riftterm.png' alt='' /> RIFTTERM</span>
        </nav>
      </header>
      {dialog === 'tunnels' && <WorkbenchTunnels store={store} open onClose={() => setDialog('')} />}
      {dialog === 'multi' && <WorkbenchMultiExec store={store} open onClose={() => setDialog('')} />}
      {dialog === 'transfers' && <WorkbenchTransfers store={store} open onClose={() => setDialog('')} />}
    </>
  )
})
