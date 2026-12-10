import { useState } from 'react'
import { auto } from 'manate/react'
import { Modal } from 'antd'
import { KeyOutlined, DesktopOutlined, CloudOutlined, CodeOutlined, GlobalOutlined, ApiOutlined, MonitorOutlined, SafetyCertificateOutlined, FolderOpenOutlined } from '@ant-design/icons'
import FormRenderer from '../bookmark-form/form-renderer'
import sessionConfig from '../bookmark-form/config/session-config'
import { sshAuthFields, sshSettings, commonFields } from '../bookmark-form/config/common-fields'
import { newBookmarkIdPrefix, settingMap } from '../../common/constants'

const protocols = [
  ['ssh', 'SSH', KeyOutlined, '#c6a343'],
  ['sftp', 'SFTP', FolderOpenOutlined, '#58b8a2'],
  ['telnet', 'Telnet', CodeOutlined, '#75a9c9'],
  ['rdp', 'RDP', DesktopOutlined, '#6293cb'],
  ['vnc', 'VNC', MonitorOutlined, '#64ad8d'],
  ['spice', 'SPICE', DesktopOutlined, '#a18cc8'],
  ['ftp', 'FTP', CloudOutlined, '#62a6d0'],
  ['ftps', 'FTPS', SafetyCertificateOutlined, '#6cba90'],
  ['serial', 'Serial', ApiOutlined, '#c9a060'],
  ['file', 'File', FolderOpenOutlined, '#c6a343'],
  ['local', 'Shell', CodeOutlined, '#78ae86'],
  ['web', 'Browser', GlobalOutlined, '#7dabc9']
]

const pickFields = (fields, names) => names.map(name => fields.find(field => field.name === name)).filter(Boolean)
function workbenchSshConfig (config, fileOnly = false) {
  const basic = pickFields(sshAuthFields, ['host', 'username', 'port', 'authType', '__auth__', 'useSshAgent', 'isMFA', 'usePasswordManager', 'type'])
  const session = pickFields(sshAuthFields, ['category', 'title', 'description'])
  session.push({ type: 'switch', name: 'riftNeverSavePassword', label: 'Never offer to save this SSH password', valuePropName: 'checked' })
  const directory = pickFields(sshAuthFields, ['startDirectory', 'startDirectoryLocal'])
  const browser = [...pickFields(sshSettings, ['enableSsh', 'enableSftp']), ...directory]
  const used = new Set([...basic, ...session, ...directory].map(field => field.name))
  const network = pickFields(sshSettings, ['__proxy__', 'proxyCommand', '__sshAlgorithms__'])
  const terminal = sshSettings.filter(field => !browser.includes(field) && !network.includes(field))
  const other = sshAuthFields.filter(field => !used.has(field.name))
  return {
    ...config,
    initValues: props => {
      const initial = config.initValues(props)
      const prefs = props.store.workbenchPreferences
      const formData = props.formData || {}
      if (formData.id?.startsWith(newBookmarkIdPrefix)) {
        if (formData.x11 === undefined) initial.x11 = !!prefs.sshDefaultX11
        if (formData.enableSftp === undefined) initial.enableSftp = prefs.sshDefaultSftp !== false
        if (formData.username === undefined && prefs.sshDefaultUser) initial.username = prefs.sshDefaultUser
      }
      return { ...initial, ...(fileOnly ? { enableSsh: false, enableSftp: true, sshSftpSplitView: false } : {}) }
    },
    normalizeConnection: item => fileOnly ? { ...item, type: 'ssh', enableSsh: false, enableSftp: true, sshSftpSplitView: false } : item,
    tabs: () => [
      { key: 'basic', label: fileOnly ? 'Basic SFTP settings' : 'Basic SSH settings', fields: basic },
      { key: 'advanced', label: 'Advanced SSH settings', fields: [...other, ...terminal] },
      { key: 'browser', label: fileOnly ? 'File browser' : 'SSH browser', fields: fileOnly ? directory : browser },
      { key: 'network', label: 'Network / Gateway', fields: [...network, commonFields.connectionHopping] },
      { key: 'session', label: 'Bookmark settings', fields: session },
      ...config.tabs().filter(tab => !['auth', 'settings', 'connectionHopping'].includes(tab.key))
    ]
  }
}

function ftpVariant (config, secure) {
  return {
    ...config,
    initValues: props => ({ ...config.initValues(props), secure }),
    normalizeConnection: item => ({ ...item, type: 'ftp', secure }),
    tabs: () => config.tabs().map(tab => ({ ...tab, label: secure ? 'FTPS settings (explicit TLS)' : 'FTP settings', fields: tab.fields.filter(field => field.name !== 'secure') }))
  }
}

function localFileVariant (config) {
  return {
    ...config,
    initValues: props => ({ ...config.initValues(props), workbenchFileOnly: true, sshSftpSplitView: false }),
    normalizeConnection: item => ({ ...item, type: 'local', workbenchFileOnly: true, sshSftpSplitView: false }),
    tabs: () => [{ key: 'files', label: 'Local file manager', fields: [commonFields.category, commonFields.colorTitle, commonFields.startDirectoryLocal, commonFields.description, commonFields.type] }]
  }
}

function displayProtocol (item) {
  if (item.type === 'local' && item.workbenchFileOnly) return 'file'
  if (item.type === 'ftp' && item.secure) return 'ftps'
  if (['ssh', 'ssh-config'].includes(item.type) && item.enableSsh === false) return 'sftp'
  return item.type === 'ssh-config' ? 'ssh' : item.type || 'ssh'
}

export default auto(function WorkbenchSessionDialog ({ store }) {
  const item = store.settingItem
  const isNew = item.id?.startsWith(newBookmarkIdPrefix)
  const [selected, setSelected] = useState(displayProtocol(item))
  const protocol = isNew ? selected : displayProtocol(item)
  const original = sessionConfig[protocol === 'sftp' ? 'ssh' : protocol === 'ftps' ? 'ftp' : protocol === 'file' ? 'local' : protocol] || sessionConfig.ssh
  const config = ['ssh', 'sftp'].includes(protocol) ? workbenchSshConfig(original, protocol === 'sftp') : ['ftp', 'ftps'].includes(protocol) ? ftpVariant(original, protocol === 'ftps') : protocol === 'file' ? localFileVariant(original) : original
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
      {protocol === 'sftp' && <p className='wb-protocol-note'>Secure file transfer over SSH, without opening a shell. Default port: 22.</p>}
      {protocol === 'ftps' && <p className='wb-protocol-note'>FTP with explicit TLS encryption and certificate verification. Default port: 21.</p>}
      {protocol === 'file' && <p className='wb-protocol-note'>Browse and manage local files in a dedicated tab.</p>}
      {protocol === 'ftp' && <p className='wb-protocol-note'>Plain FTP is unencrypted. Use SFTP or FTPS when available.</p>}
      <div className='wb-connection-form' key={protocol + item.id}>
        <FormRenderer config={config} props={props} />
      </div>
    </Modal>
  )
})
