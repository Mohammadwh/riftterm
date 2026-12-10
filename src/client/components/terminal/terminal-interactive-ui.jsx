/**
 * terminal interactive UI - renders a single interactive event modal
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './rift-login.styl'
import { Form, Button, Checkbox } from 'antd'
import { getBookmarkPasswordRequest } from '../../common/bookmark-password.js'
import Modal from '../common/modal'
import InputAutoFocus from '../common/input-auto-focus'

const e = window.translate
const FormItem = Form.Item

export default function TermInteractiveUI ({
  opts,
  onSend,
  onClose
}) {
  const [form] = Form.useForm()
  const [savePassword, setSavePassword] = useState(false)
  const bookmark = getBookmarkPasswordRequest(opts.options.bookmarkPasswordRequest)

  const inlinePassword = !!window.et.workbenchDesktop && !!opts.options.riftAccountPassword &&
    opts.options.prompts?.length === 1 && !opts.options.prompts[0].echo && !!opts.tabId
  const [password, setPassword] = useState('')
  const [host, setHost] = useState(null)
  const inputRef = useRef(null)
  useEffect(() => {
    if (!inlinePassword) return
    window.store.changeActiveTabId(opts.tabId)
    setHost(document.querySelector('.session-' + window.CSS.escape(opts.tabId)))
  }, [inlinePassword, opts.tabId])
  useEffect(() => { if (host) inputRef.current?.focus() }, [host])

  function onCancel () {
    onSend({
      id: opts.id,
      results: []
    })
    onClose()
  }
  function onOk () {
    form.submit()
  }
  function onConfirm () {
    onSend({
      id: opts.id,
      results: [opts.options.confirmResult || 'yes']
    })
    onClose()
  }
  function onIgnore () {
    onSend({
      id: opts.id,
      results: Object.keys(opts.options.prompts).map(() => '')
    })
    onClose()
  }
  function onFinish (res) {
    if (bookmark && (bookmark.afterLogin || savePassword) && res.item0) {
      const login = { username: opts.options.bookmarkUsername, password: res.item0 }
      if (opts.options.discoverSshKeysWithPassword) login.discoverSshKeysWithPassword = true
      bookmark.answers.set(opts.id, login)
    }
    onSend({
      id: opts.id,
      results: Object.values(res)
    })
    onClose()
  }
  function renderFormItem (pro, i) {
    const {
      prompt,
      echo
    } = pro
    const note = (opts.options.instructions || [])[i]
    const type = echo
      ? 'input'
      : 'password'
    return (
      <FormItem
        key={prompt + i}
        label={prompt}
        rules={[{
          required: true, message: 'required'
        }]}
      >
        <div>
          <pre>{note}</pre>
        </div>
        <FormItem noStyle name={'item' + i}>
          <InputAutoFocus
            type={type}
            placeholder={note}
          />
        </FormItem>
      </FormItem>
    )
  }
  function renderConfirmBody () {
    const instructions = opts.options.instructions || []
    return (
      <div>
        {
          instructions.map((note, index) => {
            return <pre key={note + index}>{note}</pre>
          })
        }
        <FormItem>
          <Button
            type='primary'
            onClick={onConfirm}
          >
            {opts.options.submitText || e('save')}
          </Button>
          <Button
            className='mg1l'
            onClick={onCancel}
          >
            {opts.options.cancelText || e('cancel')}
          </Button>
        </FormItem>
      </div>
    )
  }
  if (inlinePassword && host) {
    return createPortal(
      <div className='rift-terminal-login' role='region' aria-label='SSH password prompt' onClick={event => event.stopPropagation()}>
        <form autoComplete='off' onSubmit={event => { event.preventDefault(); event.stopPropagation(); if (password) { onFinish({ item0: password }); setPassword('') } }} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { setPassword(''); onCancel() } }}>
          <div className='rift-login-status'>SSH authentication required</div>
          <label htmlFor='rift-ssh-password'>{opts.options.name || 'SSH password'}:</label>
          <input ref={inputRef} id='rift-ssh-password' aria-label='SSH password' type='password' autoComplete='off' spellCheck={false} value={password} maxLength={1024} onChange={event => setPassword(event.target.value)} />
          <div className='rift-login-actions'><button type='submit' disabled={!password}>Connect</button><button type='button' onClick={() => { setPassword(''); onCancel() }}>Cancel</button></div>
          <small>Your input is hidden and is not written to the terminal log.</small>
        </form>
      </div>, host
    )
  }
  const props = {
    maskClosable: false,
    className: bookmark?.afterLogin ? 'rift-ssh-login' : undefined,
    okText: e('submit'),
    onCancel,
    onOk,
    closable: false,
    open: true,
    title: opts.options?.name || '?',
    footer: null
  }
  return (
    <Modal
      {...props}
    >
      {
        opts.options?.mode === 'confirm'
          ? renderConfirmBody()
          : (
            <Form
              form={form}
              layout='vertical'
              onFinish={onFinish}
            >
              {
                opts.options.prompts.map(renderFormItem)
              }
              {bookmark && !bookmark.afterLogin && (
                <FormItem>
                  <Checkbox checked={savePassword} onChange={event => setSavePassword(event.target.checked)}>
                    {bookmark.username
                      ? e('savePassword')
                      : `${e('save')} ${e('username')} (${opts.options.bookmarkUsername}) + ${e('password')}`}
                    {' '}({e('bookmarks')} / {bookmark.title})
                  </Checkbox>
                </FormItem>
              )}
              {bookmark?.afterLogin && <p className='text-dark'>The password is used for this login. After successful authentication, you can choose whether to save it.</p>}
              <FormItem>
                <Button
                  type='primary'
                  htmlType='submit'
                >
                  {e('submit')}
                </Button>
                <Button
                  type='dashed'
                  className='mg1l'
                  onClick={onIgnore}
                >
                  {e('ignore')}
                </Button>
                <Button
                  className='mg1l'
                  onClick={onCancel}
                >
                  {e('cancel')}
                </Button>
              </FormItem>
            </Form>
            )
      }
    </Modal>
  )
}
