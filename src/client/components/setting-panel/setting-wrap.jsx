/**
 * settings page
 */

import { Component } from 'react'
import Drawer from '../common/drawer'
import { Modal, Button } from 'antd'
import '../main/workbench-settings.styl'
import { CloseCircleOutlined } from '@ant-design/icons'
import AppDrag from '../tabs/app-drag'
import './setting-wrap.styl'

export default class SettingWrap extends Component {
  renderRightClose () {
    return (
      <CloseCircleOutlined
        className='close-setting-wrap-icon close-setting-wrap'
        onClick={this.props.onCancel}
      />
    )
  }

  render () {
    if (window.et.workbenchDesktop) {
      return (
        <Modal open={this.props.visible} onCancel={this.props.onCancel} title='RiftTerm — Advanced settings' width={1080} footer={null} centered maskClosable={false} className={'rift-advanced-settings rift-config-' + window.store.workbenchAppearance} zIndex={888}>
          <div className='rift-advanced-body'>{this.props.children}</div>
          <div className='rift-advanced-footer'>
            <span>Advanced changes are applied directly.</span>
            <Button size='small' onClick={() => { this.props.onCancel(); window.store.workbenchSettingsOpen = true }}>Back to Configuration</Button>
          </div>
        </Modal>
      )
    }
    const pops = {
      open: this.props.visible,
      onClose: this.props.onCancel,
      className: 'setting-wrap',
      size: this.props.innerWidth - window.store.leftSideBarWidth,
      zIndex: 888,
      placement: 'left'
    }
    return (
      <Drawer
        {...pops}
      >
        {this.renderRightClose()}
        <CloseCircleOutlined
          className='close-setting-wrap alt-close-setting-wrap'
          onClick={this.props.onCancel}
        />
        {
          this.props.hasNativeTitleStrip ? null : <AppDrag />
        }
        {this.props.children}
      </Drawer>
    )
  }
}
