import { useState } from 'react'
import { auto } from 'manate/react'
import { Alert, Button, Checkbox, Empty, Input, Modal } from 'antd'
import { refs } from '../common/ref'
import createTitle from '../../common/create-title'
import { statusMap } from '../../common/constants'
import TransferModal from '../sidebar/transfer-modal'

export const WorkbenchTransfers = auto(function WorkbenchTransfers ({ store, open, onClose }) {
  return (
    <Modal title='File transfers' open={open} onCancel={onClose} footer={null} width={780} destroyOnHidden>
      {store.fileTransfers.length || store.transferHistory.length
        ? <TransferModal fileTransfers={[...store.fileTransfers]} transferHistory={[...store.transferHistory]} transferTab={store.transferTab} onClose={onClose} />
        : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description='No active or recorded file transfers' />}
    </Modal>
  )
})

export const WorkbenchMultiExec = auto(function WorkbenchMultiExec ({ store, open, onClose }) {
  const [selected, setSelected] = useState([])
  const [command, setCommand] = useState('')
  const [confirm, setConfirm] = useState(false)
  const targets = store.tabs.filter(tab => tab.status === statusMap.success && ['ssh', 'ssh-config', 'local'].includes(tab.type || 'local') && refs.get('term-' + tab.id))
  const valid = targets.filter(tab => selected.includes(tab.id))
  function close () { setConfirm(false); setSelected([]); setCommand(''); onClose() }
  function send () {
    for (const tab of valid) refs.get('term-' + tab.id)?.batchInput(command)
    store.addBatchInput(command)
    close()
  }
  return (
    <Modal title='MultiExec — run in selected terminals' open={open} onCancel={close} footer={null} width={620} destroyOnHidden>
      <Alert type='warning' showIcon message='Commands are sent to every selected live terminal. Select the intended targets explicitly.' />
      {!targets.length
        ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description='Open a local terminal or connect to SSH first' />
        : (
          <div className='wb-tunnel-view'>
            <Checkbox.Group value={selected} onChange={ids => { setSelected(ids); setConfirm(false) }} style={{ display: 'flex', flexDirection: 'column', gap: 8 }} options={targets.map(tab => ({ label: createTitle(tab), value: tab.id }))} />
            <Input.TextArea aria-label='Command to send' value={command} onChange={event => { setCommand(event.target.value); setConfirm(false) }} autoSize={{ minRows: 3, maxRows: 8 }} placeholder='Enter a command' />
            {confirm
              ? <><Alert type='warning' message={'Send to ' + valid.length + ' selected terminal(s)?'} /><Button danger disabled={!valid.length || !command.trim()} onClick={send}>Confirm and send</Button><Button onClick={() => setConfirm(false)}>Cancel</Button></>
              : <Button type='primary' disabled={!valid.length || !command.trim()} onClick={() => setConfirm(true)}>Review command</Button>}
          </div>
          )}
    </Modal>
  )
})
