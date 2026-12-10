import WorkbenchHome from '../main/workbench-home'
import { Button } from 'antd'
import { RobotOutlined } from '@ant-design/icons'
import LogoElem from '../common/logo-elem.jsx'
import HistoryPanel from '../sidebar/history'
import QuickConnect from './quick-connect'
import { isAIDisabled } from '../../common/ai-feature'
import './no-session.styl'

const e = window.translate

export default function NoSessionPanel ({ height, onNewTab, onNewSsh, batch }) {
  if (window.et.workbenchDesktop) {
    return <WorkbenchHome onNewTab={onNewTab} onNewSsh={onNewSsh} batch={batch} />
  }
  const props = {
    style: {
      height: height + 'px'
    }
  }
  const handleClick = () => {
    window.openTabBatch = batch
  }

  const handleCreateAIBookmark = () => {
    window.store.onNewSshAI()
  }

  const newTabDom = window.store.hasNodePty
    ? (
      <Button
        onClick={onNewTab}
        className='add-new-tab-btn'
      >
        Start local terminal
      </Button>
      )
    : null
  return (
    <div className='no-sessions electerm-logo-bg' {...props}>
      <h1 className='workbench-home-heading'>Remote access workspace</h1>
      <p className='workbench-home-description'>Connect to a server, open a local terminal or resume a recent session.</p>
      <div className='no-session-btns workbench-home-actions'>
        {newTabDom}
        <Button
          onClick={onNewSsh}
        >
          New remote session
        </Button>
        {!isAIDisabled() && (
          <Button
            onClick={handleCreateAIBookmark}
            icon={<RobotOutlined />}
          >
            {e('createBookmarkByAI')}
          </Button>
        )}
        <QuickConnect batch={batch} />
      </div>
      <div className='no-session-logo'>
        <LogoElem />
      </div>
      <div className='no-session-history' onClick={handleClick}>
        <HistoryPanel sort />
      </div>
    </div>
  )
}
