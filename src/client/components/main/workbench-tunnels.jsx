import { useEffect, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { Alert, Button, Empty, Form, Modal, Popconfirm, Select, Space, Tabs, Tag } from 'antd'
import { ApiOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import SshTunnelForm, { defaultInitialValues } from '../bookmark-form/common/ssh-tunnel-form'
import { manageSshTunnel } from '../terminal/terminal-apis'
import formatSshTunnel from '../../common/format-ssh-tunnel'
import createTitle from '../../common/create-title'
import { statusMap } from '../../common/constants'
import uid from '../../common/uid'

const isSSH = tab => (tab.type === 'ssh' || tab.type === 'ssh-config' || (!tab.type && !!tab.authType)) && tab.enableSsh !== false && !!tab.host
const types = { forwardLocalToRemote: 'Local', forwardRemoteToLocal: 'Reverse', dynamicForward: 'SOCKS5', remoteDynamicForward: 'Reverse SOCKS5' }

function TunnelEditor ({ editor, busy, onFinish }) {
  const [form] = Form.useForm()
  return <SshTunnelForm formChild={form} initialValues={{ ...defaultInitialValues, ...editor.record }} onFinish={onFinish} isEdit={!!editor.record} submitLabel={editor.mode === 'saved' ? 'Save tunnel' : 'Start tunnel'} disabled={busy} />
}

export default auto(function WorkbenchTunnels ({ store, open, onClose }) {
  const [page, setPage] = useState('saved')
  const [savedId, setSavedId] = useState('')
  const [liveId, setLiveId] = useState('')
  const [editor, setEditor] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const bookmarks = store.bookmarks.filter(isSSH)
  const connected = store.tabs.filter(tab => isSSH(tab) && tab.status === statusMap.success)
  const saved = bookmarks.find(item => item.id === savedId) || bookmarks[0]
  const live = connected.find(item => item.id === liveId) || connected.find(item => item.id === store.activeTabId) || connected[0]
  const tabId = live?.id
  const savedTunnels = saved?.sshTunnels || []
  const liveTunnels = live?.sshTunnelResults || []

  async function request (id, command, options = {}) {
    if (!id || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const results = await manageSshTunnel(id, { command, ...options })
      if (store.tabs.some(tab => tab.id === id)) store.updateTab(id, { sshTunnelResults: results })
      if (command === 'add') setEditor(null)
    } catch (err) {
      setError(err.message || String(err))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  useEffect(() => {
    if (open && page === 'live' && tabId) request(tabId, 'list')
  }, [open, page, tabId])

  function showEditor (mode, record) {
    setError('')
    setEditor({ mode, record, targetId: mode === 'saved' ? saved.id : live.id })
  }

  function saveDefinition (data) {
    const target = store.bookmarks.find(item => item.id === editor.targetId)
    if (!target) { setError('The selected session no longer exists.'); return }
    const record = { ...data, id: editor.record?.id || uid() }
    const previous = target.sshTunnels || []
    const sshTunnels = editor.record ? previous.map(item => item.id === record.id ? record : item) : [...previous, record]
    store.editItem(target.id, { sshTunnels }, 'bookmarks')
    setEditor(null)
  }

  function deleteDefinition (id) {
    const target = store.bookmarks.find(item => item.id === saved?.id)
    if (target) store.editItem(target.id, { sshTunnels: (target.sshTunnels || []).filter(item => item.id !== id) }, 'bookmarks')
  }

  const selection = (items, selected, onChange, label) => (
    <Select
      aria-label={label}
      style={{ width: '100%' }}
      value={selected?.id}
      placeholder={label}
      onChange={id => { onChange(id); setEditor(null); setError('') }}
      options={items.map(item => ({ value: item.id, label: createTitle(item) }))}
      disabled={busy}
      showSearch
      optionFilterProp='label'
    />
  )

  const definitions = (
    <div className='wb-tunnel-view'>
      <p>Save port forwards in an SSH session. They start when that session connects and stop when its SSH transport closes.</p>
      {selection(bookmarks, saved, setSavedId, 'Saved SSH session')}
      {!saved
        ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description='Create or import an SSH session first'><Button onClick={() => { onClose(); store.onNewSsh() }}>New SSH session</Button></Empty>
        : (
          <>
            <Space wrap>
              <Button type='primary' icon={<PlusOutlined />} onClick={() => showEditor('saved')}>New tunnel</Button>
              <Button disabled={!savedTunnels.length} onClick={() => { onClose(); store.onSelectBookmark(saved.id) }}>Connect with saved tunnels</Button>
            </Space>
            {!savedTunnels.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description='No saved tunnels for this session' />}
            {savedTunnels.map((tunnel, index) => (
              <div className='wb-tunnel-row' key={tunnel.id || index}>
                <div><Tag>{types[tunnel.sshTunnel] || tunnel.sshTunnel}</Tag><strong>{tunnel.name || 'Tunnel ' + (index + 1)}</strong><div className='wb-tunnel-route'>{formatSshTunnel(tunnel)}</div></div>
                <Space>
                  <Button size='small' icon={<EditOutlined />} onClick={() => showEditor('saved', tunnel)}>Edit</Button>
                  <Popconfirm title='Remove saved tunnel?' onConfirm={() => deleteDefinition(tunnel.id)}><Button danger size='small'>Remove</Button></Popconfirm>
                </Space>
              </div>
            ))}
          </>
          )}
    </div>
  )
  const runtime = (
    <div className='wb-tunnel-view'>
      <p>Manage forwarding on a connected SSH session. Temporary tunnels do not change saved connection settings.</p>
      {selection(connected, live, setLiveId, 'Connected SSH session')}
      {!live
        ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description='Connect to an SSH server before starting a live tunnel' />
        : (
          <>
            <Space>
              <Button type='primary' disabled={busy} icon={<PlusOutlined />} onClick={() => showEditor('live')}>New live tunnel</Button>
              <Button disabled={busy} icon={<ReloadOutlined />} onClick={() => request(tabId, 'list')}>Refresh</Button>
            </Space>
            {!liveTunnels.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description='No tunnels on this connection' />}
            {liveTunnels.map(({ id, sshTunnel, status, error, temporary }) => (
              <div className='wb-tunnel-row' key={id}>
                <div><Tag color={status === 'running' ? 'green' : status === 'error' ? 'red' : 'default'}>{status}</Tag><Tag>{types[sshTunnel.sshTunnel] || sshTunnel.sshTunnel}</Tag><strong>{sshTunnel.name || 'Tunnel'}</strong><div className='wb-tunnel-route'>{formatSshTunnel(sshTunnel)}</div><small>{temporary ? 'Temporary' : 'From saved session'}</small>{error && <Alert type='error' message={error} />}</div>
                <Space>
                  <Button size='small' disabled={busy || status === 'starting' || status === 'stopping'} onClick={() => request(tabId, status === 'running' ? 'stop' : 'start', { tunnelId: id })}>{status === 'running' ? 'Stop' : 'Start'}</Button>
                  <Popconfirm title='Stop and remove this tunnel?' onConfirm={() => request(tabId, 'remove', { tunnelId: id })}><Button danger size='small' disabled={busy || status === 'starting' || status === 'stopping'}>Remove</Button></Popconfirm>
                </Space>
              </div>
            ))}
          </>
          )}
    </div>
  )
  return (
    <Modal open={open} title={<><ApiOutlined /> SSH tunnel manager</>} onCancel={() => { setEditor(null); setError(''); onClose() }} footer={null} width={760} destroyOnHidden>
      {error && <Alert type='error' showIcon message={error} />}
      <Tabs activeKey={page} onChange={key => { setPage(key); setEditor(null); setError('') }} items={[{ key: 'saved', label: 'Saved tunnels', children: definitions }, { key: 'live', label: 'Live connections', children: runtime }]} />
      {editor && (
        <Modal open title={editor.record ? 'Edit SSH tunnel' : 'Create SSH tunnel'} footer={null} width={640} onCancel={() => setEditor(null)} destroyOnHidden>
          <Alert type='info' showIcon message='Loopback addresses are the default. Only expose listening ports to other hosts when you intend to.' />
          <div className='wb-tunnel-editor'>
            <TunnelEditor key={editor.mode + editor.targetId + (editor.record?.id || '')} editor={editor} busy={busy} onFinish={data => editor.mode === 'saved' ? saveDefinition(data) : request(editor.targetId, 'add', { tunnel: data })} />
          </div>
        </Modal>
      )}
    </Modal>
  )
})
