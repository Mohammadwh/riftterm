import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { StarFilled, HistoryOutlined, PlusOutlined, DownOutlined, UpOutlined, SettingOutlined, CodeOutlined, ImportOutlined, ExportOutlined, FolderOpenOutlined } from '@ant-design/icons'
import BookmarkSelect from '../sidebar/bookmark-select'
import HistoryPanel from '../sidebar/history'
import QuickConnect from '../tabs/quick-connect'
import { workbenchSftpDock, isWorkbenchSshTab } from './workbench-dock'
import { refs } from '../common/ref'
import './workbench.styl'

export default auto(function WorkbenchSidebar ({ store }) {
  const drag = useRef(null)
  const [dragging, setDragging] = useState(false)
  const hostRef = useRef(null)
  const tab = store.tabs.find(item => item.id === store.activeTabId)
  const remoteAvailable = isWorkbenchSshTab(tab)
  const page = store.sidebarPanelTab === 'files' && remoteAvailable ? 'files' : store.sidebarPanelTab === 'history' ? 'history' : 'bookmarks'
  useLayoutEffect(() => {
    const host = hostRef.current
    host.appendChild(workbenchSftpDock)
    return () => { if (host.contains(workbenchSftpDock)) host.removeChild(workbenchSftpDock) }
  }, [])
  useEffect(() => {
    if (remoteAvailable && store.workbenchPreferences.sshAutoBrowser) store.handleSidebarPanelTab('files')
    else if (!remoteAvailable && store.sidebarPanelTab === 'files') store.handleSidebarPanelTab('bookmarks')
  }, [tab?.id, tab?.status, remoteAvailable])
  const previousPage = useRef(page)
  useEffect(() => {
    if (page === 'files' && previousPage.current !== page && store.config.autoRefreshWhenSwitchToSftp) {
      const sftp = refs.get('sftp-' + tab?.id)
      if (sftp?.sftp && !sftp.state.loadingSftp) sftp.remoteList()
    }
    previousPage.current = page
  }, [page, tab?.id])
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
          <button type='button' title='Remote file browser' aria-pressed={page === 'files'} disabled={!remoteAvailable} onClick={() => select('files')}><FolderOpenOutlined /><span>SFTP</span></button>
          <button type='button' title='Connection history' aria-pressed={page === 'history'} onClick={() => select('history')}><HistoryOutlined /><span>History</span></button>
          <button type='button' title='Quick commands' onClick={() => store.toggleQuickCommandsPanel()}><CodeOutlined /><span>Commands</span></button>
          <button type='button' title='Settings' onClick={() => store.openSetting()}><SettingOutlined /><span>Settings</span></button>
        </nav>
        <section className='wb-session-dock'>
          <header className='wb-dock-title'>
            {page === 'files' ? <><FolderOpenOutlined /> <strong>SSH browser</strong></> : page === 'bookmarks' ? <><StarFilled /> <strong>Sessions</strong></> : <><HistoryOutlined /> <strong>Recent sessions</strong></>}
            <button type='button' title='New session' aria-label='New session' onClick={() => store.onNewSsh()}><PlusOutlined /></button>
          </header>
          {page === 'bookmarks' && (
            <div className='wb-dock-actions'>
              <button type='button' title='Expand all folders' onClick={() => store.expandBookmarks()}><DownOutlined /></button>
              <button type='button' title='Collapse all folders' onClick={() => store.collapseBookmarks()}><UpOutlined /></button>
              <button type='button' title='Import sessions' onClick={() => { store.riftTransferRequest = { kind: 'sessions', mode: 'import' } }}><ImportOutlined /></button>
              <button type='button' title='Export sessions' onClick={() => { store.riftTransferRequest = { kind: 'sessions', mode: 'export' } }}><ExportOutlined /></button>
              <span>{store.bookmarks.length} saved</span>
            </div>
          )}
          <div className='wb-dock-content' style={{ display: page === 'files' ? 'none' : undefined }}>
            {page === 'history'
              ? <HistoryPanel store={store} />
              : <BookmarkSelect store={store} from='workbench' />}
          </div>
          <div className='wb-remote-dock' ref={hostRef} style={{ display: page === 'files' ? 'flex' : 'none' }} />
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
