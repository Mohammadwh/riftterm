import { auto } from 'manate/react'
import { Dropdown } from 'antd'
import { PlusCircleFilled, CodeOutlined, StarFilled, AppstoreOutlined, SettingFilled, QuestionCircleFilled, HistoryOutlined, DesktopOutlined, ImportOutlined, BarChartOutlined, SearchOutlined } from '@ant-design/icons'
import './workbench.styl'

export default auto(function WorkbenchToolbar ({ store }) {
  const showSessions = (tab = 'bookmarks') => store.handleSidebarPanelTab(tab)
  const local = () => store.addTab()
  const newSession = () => store.onNewSsh()
  const splitItems = [
    { key: 'c1', label: 'Single terminal' },
    { key: 'c2', label: 'Two terminals side by side' },
    { key: 'r2', label: 'Two terminals stacked' },
    { key: 'c2x2', label: 'Four terminals' }
  ]
  const menuItem = (key, label, onClick) => ({ key, label, onClick })
  const menus = [
    ['Terminal', [menuItem('local', 'Start local terminal', local), menuItem('find', 'Find in terminal', () => store.toggleTerminalSearch())]],
    ['Sessions', [menuItem('new', 'New remote session', newSession), menuItem('saved', 'Saved sessions', () => showSessions()), menuItem('history', 'Recent sessions', () => showSessions('history')), menuItem('ssh', 'Import SSH config', () => { store.showSshConfigModal = true })]],
    ['View', splitItems.map(item => ({ ...item, onClick: () => store.setLayout(item.key) }))],
    ['Tools', [menuItem('commands', 'Quick commands', () => store.toggleQuickCommandsPanel()), menuItem('monitor', 'Remote system information', () => store.toggleInfoPanel())]],
    ['Settings', [menuItem('settings', 'Configuration', () => store.openSetting()), menuItem('theme', 'Terminal colors', () => store.openTerminalThemes())]],
    ['Help', [menuItem('about', 'About Workbench', () => store.openAbout())]]
  ]
  const actions = [
    { label: 'Session', icon: PlusCircleFilled, color: '#269452', action: newSession },
    { label: 'Terminal', icon: CodeOutlined, color: '#3e596d', action: local, disabled: !store.hasNodePty },
    { label: 'Sessions', icon: StarFilled, color: '#d8a31a', action: () => showSessions() },
    { label: 'History', icon: HistoryOutlined, color: '#327ac0', action: () => showSessions('history') },
    { label: 'Import', icon: ImportOutlined, color: '#337bb5', action: () => { store.showSshConfigModal = true } },
    { label: 'View', icon: DesktopOutlined, color: '#398c80', action: () => store.setLayout('c1') },
    { label: 'Commands', icon: CodeOutlined, color: '#66559a', action: () => store.toggleQuickCommandsPanel() },
    { label: 'Monitor', icon: BarChartOutlined, color: '#378763', action: () => store.toggleInfoPanel(), disabled: !store.currentTab },
    { label: 'Find', icon: SearchOutlined, color: '#53667b', action: () => store.toggleTerminalSearch(), disabled: !store.currentTab },
    { label: 'Settings', icon: SettingFilled, color: '#356eb7', action: () => store.openSetting() },
    { label: 'Help', icon: QuestionCircleFilled, color: '#2c85c4', action: () => store.openAbout() }
  ]
  return (
    <header className='wb-chrome'>
      <nav className='wb-menubar' aria-label='Application menu'>
        {menus.map(([label, items]) => (
          <Dropdown key={label} menu={{ items }} trigger={['click']}><button type='button'>{label}</button></Dropdown>
        ))}
      </nav>
      <nav className='workbench-toolbar' aria-label='Workbench tools'>
        {actions.slice(0, 6).map(({ label, icon: Icon, action, disabled, color }) => (
          <button type='button' key={label} title={label} onClick={action} disabled={disabled}><Icon style={{ color }} aria-hidden='true' /><span>{label}</span></button>
        ))}
        <Dropdown menu={{ items: splitItems, onClick: ({ key }) => store.setLayout(key) }} trigger={['click']}>
          <button type='button' title='Split terminal layout'><AppstoreOutlined style={{ color: '#327ac0' }} /><span>Split</span></button>
        </Dropdown>
        <div className='wb-ribbon-divider' />
        {actions.slice(6).map(({ label, icon: Icon, action, disabled, color }) => (
          <button type='button' key={label} title={label} onClick={action} disabled={disabled}><Icon style={{ color }} aria-hidden='true' /><span>{label}</span></button>
        ))}
        <span className='workbench-wordmark'>WORKBENCH</span>
      </nav>
    </header>
  )
})
