import { useState } from 'react'
import { auto } from 'manate/react'
import { Modal } from 'antd'
import { KeyOutlined, DesktopOutlined, CloudOutlined, CodeOutlined, GlobalOutlined, ApiOutlined, MonitorOutlined } from '@ant-design/icons'
import FormRenderer from '../bookmark-form/form-renderer'
import sessionConfig from '../bookmark-form/config/session-config'
import { sshAuthFields, sshSettings, commonFields } from '../bookmark-form/config/common-fields'
import { newBookmarkIdPrefix, settingMap } from '../../common/constants'

const protocols = [
  ['ssh', 'SSH', KeyOutlined, '#c6a343'],
  ['telnet', 'Telnet', CodeOutlined, '#75a9c9'],
  ['rdp', 'RDP', DesktopOutlined, '#6293cb'],
  ['vnc', 'VNC', MonitorOutlined, '#64ad8d'],
  ['spice', 'SPICE', DesktopOutlined, '#a18cc8'],
  ['ftp', 'FTP', CloudOutlined, '#62a6d0'],
  ['serial', 'Serial', ApiOutlined, '#c9a060'],
  ['local', 'Shell', CodeOutlined, '#78ae86'],
  ['web', 'Browser', GlobalOutlined, '#7dabc9']
]

const pickFields = (fields, names) => names.map(name => fields.find(field => field.name === name)).filter(Boolean)
function workbenchSshConfig (config) {
  const basic = pickFields(sshAuthFields, ['host', 'username', 'port', 'authType', '__auth__', 'useSshAgent', 'isMFA', 'usePasswordManager', 'type'])
  const session = pickFields(sshAuthFields, ['category', 'title', 'description'])
  const directory = pickFields(sshAuthFields, ['startDirectory', 'startDirectoryLocal'])
  const browser = [...pickFields(sshSettings, ['enableSsh', 'enableSftp']), ...directory]
  const used = new Set([...basic, ...session, ...directory].map(field => field.name))
  const network = pickFields(sshSettings, ['__proxy__', 'proxyCommand', '__sshAlgorithms__'])
  const terminal = sshSettings.filter(field => !browser.includes(field) && !network.includes(field))
  const other = sshAuthFields.filter(field => !used.has(field.name))
  return {
    ...config,
    tabs: () => [
      { key: 'basic', label: 'Basic SSH settings', fields: basic },
      { key: 'advanced', label: 'Advanced SSH settings', fields: [...other, ...terminal] },
      { key: 'browser', label: 'SSH browser', fields: browser },
      { key: 'network', label: 'Network / Gateway', fields: [...network, commonFields.connectionHopping] },
      { key: 'session', label: 'Bookmark settings', fields: session },
      ...config.tabs().filter(tab => !['auth', 'settings', 'connectionHopping'].includes(tab.key))
    ]
  }
}

export default auto(function WorkbenchSessionDialog ({ store }) {
  const item = store.settingItem
  const isNew = item.id?.startsWith(newBookmarkIdPrefix)
  const [selected, setSelected] = useState(item.type || 'ssh')
  const protocol = isNew ? selected : item.type || 'ssh'
  const original = sessionConfig[protocol] || sessionConfig.ssh
  const config = protocol === 'ssh' ? workbenchSshConfig(original) : original
  const close = () => { store.workbenchSessionDialog = false }
  const props = {
    store,
    formData: item,
    type: settingMap.bookmarks,
    hide: close,
    currentBookmarkGroupId: store.currentBookmarkGroupId,
    config: store.config,
    bookmarks: store.bookmarks,
    bookmarkGroups: store.bookmarkGroups,
    widgetInstancesLength: store.widgetInstances.length,
    serials: store.serials,
    loaddingSerials: store.loaddingSerials,
    workbenchDialog: true
  }
  return (
    <Modal open title='Session settings' width={850} footer={null} onCancel={close} className='wb-session-dialog' destroyOnHidden>
      <div className='wb-protocol-title'>Choose a session type</div>
      <nav className='wb-protocols' aria-label='Session protocol'>
        {protocols.map(([type, label, Icon, color]) => (
          <button type='button' key={type} title={label} aria-pressed={protocol === type} disabled={!isNew && protocol !== type} onClick={() => setSelected(type)}>
            <Icon style={{ color }} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className='wb-connection-form' key={protocol + item.id}>
        <FormRenderer config={config} props={props} />
      </div>
    </Modal>
  )
})
