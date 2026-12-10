import { useState } from 'react'
import { auto } from 'manate/react'
import { CodeOutlined, PlusCircleFilled, SearchOutlined, KeyOutlined, HistoryOutlined } from '@ant-design/icons'
import createTitle from '../../common/create-title'

export default auto(function WorkbenchHome ({ onNewTab, onNewSsh, batch }) {
  const { store } = window
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const matches = search ? store.bookmarks.filter(item => createTitle(item).toLowerCase().includes(search)).slice(0, 12) : []
  const recent = store.config.disableConnectionHistory ? [] : store.history.filter(item => item.tab).slice(0, 9)
  const openSaved = id => store.onSelectBookmark(id, batch)
  const openRecent = item => {
    window.openTabBatch = batch
    store.onSelectHistory(item.tab)
  }
  return (
    <div className='no-sessions wb-home' aria-label='Workbench home'>
      <div className='wb-home-center'>
        <div className='wb-brand'>
          <div className='wb-brand-icon'><CodeOutlined /></div>
          <div><h1>Workbench</h1><span>Remote access &amp; terminal</span></div>
        </div>
        <div className='wb-home-actions'>
          <button type='button' disabled={!store.hasNodePty} onClick={onNewTab}><PlusCircleFilled /> Start local terminal</button>
          <button type='button' onClick={onNewSsh}><KeyOutlined /> New remote session</button>
        </div>
        <form className='wb-home-search' onSubmit={event => { event.preventDefault(); if (matches.length) openSaved(matches[0].id) }}>
          <SearchOutlined />
          <input type='search' aria-label='Find saved session' placeholder='Find existing session or server name...' value={query} onChange={event => setQuery(event.target.value)} />
        </form>
        {search
          ? <section className='wb-recent'><h2>Search results</h2>{matches.length ? <div className='wb-recent-grid'>{matches.map(item => <button key={item.id} title={createTitle(item)} onClick={() => openSaved(item.id)}><KeyOutlined /><span>{createTitle(item)}</span></button>)}</div> : <p>No matching saved sessions.</p>}</section>
          : <section className='wb-recent'>
            <h2><HistoryOutlined /> Recent sessions</h2>
            {recent.length
              ? <div className='wb-recent-grid'>{recent.map(item => <button key={item.id} title={createTitle(item.tab)} onClick={() => openRecent(item)}><KeyOutlined /><span>{createTitle(item.tab)}</span></button>)}</div>
              : <p>New connections will appear here. Use the session tree on the left to get started.</p>}
          </section>}
      </div>
      <div className='wb-home-footer'>SSH · SFTP · RDP · VNC · Local terminals</div>
    </div>
  )
})
