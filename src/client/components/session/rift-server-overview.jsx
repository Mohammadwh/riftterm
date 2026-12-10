import { useMemo } from 'react'
import { auto } from 'manate/react'
import { DesktopOutlined, UserOutlined, CloseOutlined, InfoCircleOutlined } from '@ant-design/icons'
import { useRemoteMonitor } from '../remote-monitor/session-monitor'
import { groupOf, formatDuration } from '../remote-monitor/monitor-model'

export default auto(function RiftServerOverview ({ store, tab, cwd }) {
  const groups = useMemo(() => ['sysinfo', 'identity'], [])
  const connected = tab.status === 'success'
  const snapshot = useRemoteMonitor(tab.id, groups, connected)
  const sys = groupOf(snapshot, 'sysinfo')
  const identity = groupOf(snapshot, 'identity')
  const info = sys.data || {}
  const account = identity.data || {}
  const endpoint = store.config.hideIP ? 'Hidden host' : tab.host
  const host = info.hostname || endpoint
  const ip = store.config.hideIP ? null : account.ip
  const unavailable = connected && ['error', 'unsupported'].includes(sys.status) && !sys.data
  const loading = connected && !sys.data && !unavailable
  const details = [
    ['OS', info.os],
    ['Kernel', info.kernel],
    ['Architecture', info.arch],
    ['IP', ip],
    ['Shell', account.shell],
    ['Uptime at connection', account.uptime === undefined ? null : formatDuration(account.uptime)],
    ['Load at connection', account.load],
    ['Working directory', cwd]
  ].filter(([, value]) => value)
  return (
    <div className='rift-server-overview' aria-label='Server overview'>
      <div className='rift-overview-scroll'>
        <span className={'rift-overview-connection ' + (connected ? 'connected' : '')}>
          <span className={'rift-terminal-status ' + (tab.status || 'default')} />
          {connected ? 'SSH connected' : tab.status === 'error' ? 'Disconnected' : 'Connecting'}
        </span>
        <span className='rift-overview-field' title={host}><DesktopOutlined /> {host}</span>
        {(account.user || tab.username) && <span className='rift-overview-field'><UserOutlined /> {account.user || tab.username}</span>}
        {loading && <span className='rift-overview-field'>Reading server information…</span>}
        {unavailable && <span className='rift-overview-field'>Server details unavailable</span>}
        {details.map(([label, value]) => <span className='rift-overview-field' key={label} title={label + ': ' + value}><small>{label}</small> {value}</span>)}
      </div>
      <button type='button' title='Detailed server information' aria-label='Detailed server information' disabled={!connected} onClick={() => store.toggleInfoPanel()}><InfoCircleOutlined /></button>
      <button type='button' title='Hide server overview' aria-label='Hide server overview' onClick={() => store.setWorkbenchServerInfo(false)}><CloseOutlined /></button>
    </div>
  )
})
