import { useState } from 'react'
import { auto } from 'manate/react'
import { Dropdown } from 'antd'
import { PlusCircleFilled, CodeOutlined, StarFilled, AppstoreOutlined, SettingFilled, QuestionCircleFilled, HistoryOutlined, DesktopOutlined, ImportOutlined, BarChartOutlined, SearchOutlined, ApiOutlined, SwapOutlined, ThunderboltOutlined, BulbOutlined } from '@ant-design/icons'
import WorkbenchTunnels from './workbench-tunnels'
import { WorkbenchTransfers, WorkbenchMultiExec } from './workbench-tools'
import { classicLogPreset } from '../../common/rift-classic-terminal'
import { mergeKeywordPreset } from '../../common/keyword-presets'
import './workbench.styl'

export default auto(function WorkbenchToolbar ({ store }) {
  const [dialog, setDialog] = useState('')
  const activeTab = store.tabs.find(tab => tab.id === store.activeTabId)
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
      menuItem('logcolors', 'Add log highlight preset (new sessions)', () => store.updateConfig({ keywords: mergeKeywordPreset(store.config.keywords || [], classicLogPreset), disableKeywordHighlight: false }))
    ]],
    ['Sessions', [menuItem('new', 'New remote session', newSession), menuItem('saved', 'Saved sessions', () => showSessions()), menuItem('history', 'Recent sessions', () => showSessions('history')), menuItem('ssh', 'Import SSH config', () => { store.showSshConfigModal = true })]],
    ['View', [...splitItems.map(item => ({ ...item, onClick: () => store.setLayout(item.key) })), { type: 'divider' }, menuItem('dark', 'Dark appearance', () => store.setWorkbenchAppearance('dark')), menuItem('light', 'Light appearance', () => store.setWorkbenchAppearance('light'))]],
    ['Tools', [menuItem('tunnels', 'SSH tunnel manager', () => setDialog('tunnels')), menuItem('multiexec', 'MultiExec', () => setDialog('multi')), menuItem('transfers', 'File transfers', () => setDialog('transfers')), menuItem('commands', 'Quick commands', () => store.toggleQuickCommandsPanel()), menuItem('monitor', 'Remote system information', () => store.toggleInfoPanel())]],
    ['Settings', [menuItem('settings', 'Configuration', () => store.openSetting()), menuItem('appearance', 'Switch light/dark appearance', toggleTheme), menuItem('theme', 'Terminal colors', () => store.openTerminalThemes())]],
    ['Help', [menuItem('about', 'About RiftTerm', () => store.openAbout())]]
  ]
  const actions = [
    { label: 'Session', icon: PlusCircleFilled, color: '#269452', action: newSession },
    { label: 'Terminal', icon: CodeOutlined, color: '#536f87', action: local, disabled: !store.hasNodePty },
    { label: 'Sessions', icon: StarFilled, color: '#d8a31a', action: () => showSessions() },
    { label: 'History', icon: HistoryOutlined, color: '#327ac0', action: () => showSessions('history') },
    { label: 'Import', icon: ImportOutlined, color: '#337bb5', action: () => { store.showSshConfigModal = true } },
    { label: 'View', icon: DesktopOutlined, color: '#398c80', action: () => store.setLayout('c1') },
    { label: 'MultiExec', icon: ThunderboltOutlined, color: '#c6953c', action: () => setDialog('multi') },
    { label: 'Tunneling', icon: ApiOutlined, color: '#4c91c8', action: () => setDialog('tunnels') },
    { label: 'Transfers', icon: SwapOutlined, color: '#398c80', action: () => setDialog('transfers') },
    { label: 'Commands', icon: CodeOutlined, color: '#927cc3', action: () => store.toggleQuickCommandsPanel() },
    { label: 'Monitor', icon: BarChartOutlined, color: '#378763', action: () => store.toggleInfoPanel(), disabled: !activeTab },
    { label: 'Find', icon: SearchOutlined, color: '#738ba2', action: () => store.toggleTerminalSearch(), disabled: !activeTab },
    { label: 'Theme', icon: BulbOutlined, color: '#d3aa50', action: toggleTheme },
    { label: 'Settings', icon: SettingFilled, color: '#5286c5', action: () => store.openSetting() },
    { label: 'Help', icon: QuestionCircleFilled, color: '#2c85c4', action: () => store.openAbout() }
  ]
  function renderAction ({ label, icon: Icon, action, disabled, color }) {
    return <button type='button' key={label} title={label} onClick={action} disabled={disabled}><Icon style={{ color }} aria-hidden='true' /><span>{label}</span></button>
  }
  return (
    <>
      <header className='wb-chrome'>
        <nav className='wb-menubar' aria-label='Application menu'>
          {menus.map(([label, items]) => (
            <Dropdown key={label} menu={{ items }} trigger={['click']}><button type='button'>{label}</button></Dropdown>
          ))}
        </nav>
        <nav className='workbench-toolbar' aria-label='Workbench tools'>
          {actions.slice(0, 6).map(renderAction)}
          <Dropdown menu={{ items: splitItems, onClick: ({ key }) => store.setLayout(key) }} trigger={['click']}>
            <button type='button' title='Split terminal layout'><AppstoreOutlined style={{ color: '#327ac0' }} /><span>Split</span></button>
          </Dropdown>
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
