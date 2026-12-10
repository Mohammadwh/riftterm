import { useRef, useState } from 'react'
import { auto } from 'manate/react'
import { StarFilled, HistoryOutlined, PlusOutlined, DownOutlined, UpOutlined, SettingOutlined, CodeOutlined, ImportOutlined } from '@ant-design/icons'
import BookmarkSelect from '../sidebar/bookmark-select'
import HistoryPanel from '../sidebar/history'
import QuickConnect from '../tabs/quick-connect'
import './workbench.styl'

export default auto(function WorkbenchSidebar ({ store }) {
  const drag = useRef(null)
  const [dragging, setDragging] = useState(false)
  const page = store.sidebarPanelTab === 'history' ? 'history' : 'bookmarks'
  const select = page => store.handleSidebarPanelTab(page)
  const startResize = e => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, width: store.leftSidePanelWidth }
    setDragging(true)
  }
  const resize = e => {
    if (!drag.current) return
    const width = Math.max(190, Math.min(440, drag.current.width + e.clientX - drag.current.x))
    store.setLeftSidePanelWidth(width)
  }
  const finishResize = () => {
    drag.current = null
    setDragging(false)
    store.triggerResize()
  }
  return (
    <aside className='wb-sidebar' aria-label='Saved sessions' style={{ width: store.leftSidePanelWidth }}>
      <div className='wb-quick-connect'>
        <QuickConnect batch={store.batch || 0} inputOnly />
      </div>
      <div className='wb-sidebar-body'>
        <nav className='wb-side-rail' aria-label='Sidebar views'>
          <button type='button' title='Saved sessions' aria-pressed={page === 'bookmarks'} onClick={() => select('bookmarks')}><StarFilled /><span>Sessions</span></button>
          <button type='button' title='Connection history' aria-pressed={page === 'history'} onClick={() => select('history')}><HistoryOutlined /><span>History</span></button>
          <button type='button' title='Quick commands' onClick={() => store.toggleQuickCommandsPanel()}><CodeOutlined /><span>Commands</span></button>
          <button type='button' title='Settings' onClick={() => store.openSetting()}><SettingOutlined /><span>Settings</span></button>
        </nav>
        <section className='wb-session-dock'>
          <header className='wb-dock-title'>
            {page === 'bookmarks' ? <><StarFilled /> <strong>User sessions</strong></> : <><HistoryOutlined /> <strong>Recent sessions</strong></>}
            <button type='button' title='New session' aria-label='New session' onClick={() => store.onNewSsh()}><PlusOutlined /></button>
          </header>
          {page === 'bookmarks' && (
            <div className='wb-dock-actions'>
              <button type='button' title='Expand all folders' onClick={() => store.expandBookmarks()}><DownOutlined /></button>
              <button type='button' title='Collapse all folders' onClick={() => store.collapseBookmarks()}><UpOutlined /></button>
              <button type='button' title='Import SSH configuration' onClick={() => { store.showSshConfigModal = true }}><ImportOutlined /></button>
              <span>{store.bookmarks.length} saved</span>
            </div>
          )}
          <div className='wb-dock-content'>
            {page === 'bookmarks'
              ? <BookmarkSelect store={store} from='workbench' />
              : <HistoryPanel store={store} />}
          </div>
          {page === 'bookmarks' && !store.bookmarks.length && !store.initLoadingData && (
            <div className='wb-dock-empty'>
              <p>No saved sessions yet.</p>
              <button type='button' onClick={() => store.onNewSsh()}>Create a session</button>
              <button type='button' onClick={() => { store.showSshConfigModal = true }}>Import SSH config</button>
            </div>
          )}
        </section>
      </div>
      <div className={'wb-dock-resizer' + (dragging ? ' dragging' : '')} role='separator' aria-label='Resize sessions panel' aria-orientation='vertical' onPointerDown={startResize} onPointerMove={resize} onPointerUp={finishResize} onPointerCancel={finishResize} />
    </aside>
  )
})
