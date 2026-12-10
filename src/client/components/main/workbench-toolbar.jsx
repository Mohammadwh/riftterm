import { PlusCircleOutlined, CodeOutlined, FolderOpenOutlined, AppstoreOutlined, SettingOutlined, InfoCircleOutlined, HistoryOutlined } from '@ant-design/icons'
import './workbench.styl'

export default function WorkbenchToolbar ({ store }) {
  const showSessions = (tab) => {
    store.setOpenedSideBar('bookmarks')
    store.handleSidebarPanelTab(tab)
    if (!store.pinned) store.handlePin()
    store.triggerResize()
  }
  const actions = [
    { label: 'Session', icon: PlusCircleOutlined, action: () => store.onNewSsh() },
    { label: 'Terminal', icon: CodeOutlined, action: () => store.addTab(), disabled: !store.hasNodePty },
    { label: 'Sessions', icon: FolderOpenOutlined, action: () => showSessions('bookmarks') },
    { label: 'History', icon: HistoryOutlined, action: () => showSessions('history') },
    { label: 'Split', icon: AppstoreOutlined, action: () => store.setLayout(store.layout === 'c1' ? 'c2' : 'c1') },
    { label: 'Settings', icon: SettingOutlined, action: () => store.openSetting() },
    { label: 'Help', icon: InfoCircleOutlined, action: () => store.openAbout() }
  ]
  return (
    <nav className='workbench-toolbar' aria-label='Workbench tools'>
      {actions.map(({ label, icon: Icon, action, disabled }) => (
        <button type='button' key={label} title={label} onClick={action} disabled={disabled}>
          <Icon aria-hidden='true' />
          <span>{label}</span>
        </button>
      ))}
      <span className='workbench-wordmark'>WORKBENCH</span>
    </nav>
  )
}
