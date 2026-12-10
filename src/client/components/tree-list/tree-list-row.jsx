import { memo } from 'react'
import { Dropdown, Modal } from 'antd'
import { PlayCircleOutlined, EditOutlined, CopyOutlined, FolderAddOutlined, FolderOpenOutlined, DeleteOutlined, SwapOutlined, PlusOutlined, ImportOutlined, ExportOutlined } from '@ant-design/icons'
import { defaultBookmarkGroupId } from '../../common/constants'
import TreeExpander from './tree-expander'
import TreeListItem from './tree-list-item'
import TreeItemOp from './tree-item-op'
import {
  isTreeIndentCapped,
  treeGroupPaddingPx,
  treeIndentPx
} from './tree-list-layout'
import createName from '../../common/create-title'

// memoized: VirtualTreeList re-renders every scroll frame and re-invokes
// renderItem for the whole visible window; without memo each row (including
// the antd Popconfirm/Tooltip in TreeItemOp) re-renders per frame.
// `expanded` is a boolean (not the expandedKeys array) because the array is
// mutated in place, so identity-based memo comparison would miss changes.
function TreeListRow (props) {
  const {
    row,
    keyword,
    expanded,
    activeItemId,
    selectedRowKey,
    staticList,
    workbenchTree,
    onContextRow,
    onOpenBookmark,
    leftSidePanelWidth,
    handleExpand,
    handleUnExpand,
    del,
    openAll,
    openMoveModal,
    editItem,
    addSubCat,
    onSelect,
    duplicateItem,
    onDragStart,
    onDrop,
    onDragEnter,
    onDragLeave,
    onDragOver,
    isHidden
  } = props
  const { item, isGroup, parentId, depth } = row
  const groupHasChildren = Boolean(
    item?.bookmarkIds?.length ||
    item?.bookmarkGroupIds?.length
  )
  // `path` is the ancestor chain built by buildVisibleTreeRows; joined here so
  // TreeListItem's memo comparison stays a string comparison (the row objects
  // are rebuilt on every render, an array prop would never compare equal).
  // A single ancestor carries no disambiguation ("Default / host" is noise), so
  // the prefix only starts once an item sits two or more groups deep.
  const itemPath = (row.path || []).length > 1
    ? row.path.join(' / ')
    : ''
  const groupName = item.id === defaultBookmarkGroupId && workbenchTree ? 'User sessions' : item.title
  const fullName = isGroup ? groupName : createName(item)
  const shortName = item.title || (item.host ? (window.store.config.hideIP ? fullName : (item.username || item.user ? (item.username || item.user) + '@' : '') + item.host) : item.path || fullName)
  const itemProps = {
    item,
    isGroup,
    parentId,
    itemLabel: isGroup ? (groupName || '') : workbenchTree ? shortName : fullName,
    itemTooltip: isGroup ? groupName : fullName,
    workbenchTree,
    itemColor: item?.color,
    itemIcon: item?.icon,
    itemDescription: item?.description,
    itemLevel: item?.level,
    itemPath,
    indentCapped: isTreeIndentCapped(depth),
    leftSidePanelWidth,
    staticList,
    selectedItemId: activeItemId,
    rowSelected: selectedRowKey === row.key,
    del,
    openAll,
    openMoveModal,
    editItem,
    addSubCat,
    onSelect,
    duplicateItem,
    onDragStart,
    onDrop,
    onDragEnter,
    onDragLeave,
    onDragOver,
    keyword
  }

  const isDefault = item.id === defaultBookmarkGroupId
  const menuAction = (key, label, icon, handle, extra = {}) => ({ key, label, icon, onClick: ({ domEvent }) => { domEvent.stopPropagation(); handle(domEvent) }, ...extra })
  const confirmDelete = event => Modal.confirm({
    title: isGroup ? 'Delete folder?' : 'Delete saved session?',
    content: isGroup ? 'Sessions and subfolders will be moved to the parent folder.' : 'The saved connection will be removed. Open terminals will stay connected.',
    okText: 'Delete',
    okButtonProps: { danger: true },
    onOk: () => del(item, event)
  })
  const menu = isGroup
    ? [
        menuAction('new', 'New session here', <PlusOutlined />, () => { window.store.currentBookmarkGroupId = item.id; window.store.onNewSsh() }),
        menuAction('folder', 'New folder', <FolderAddOutlined />, event => addSubCat(event, item)),
        menuAction('openAll', 'Open all sessions', <FolderOpenOutlined />, () => openAll(item)),
        menuAction('import', 'Import sessions into this folder…', <ImportOutlined />, () => { window.store.riftTransferRequest = { kind: 'sessions', mode: 'import', folderId: item.id } }),
        menuAction('export', 'Export sessions from this folder…', <ExportOutlined />, () => { window.store.riftTransferRequest = { kind: 'sessions', mode: 'export', folderId: item.id } }),
        { type: 'divider' },
        menuAction('rename', 'Edit folder', <EditOutlined />, event => editItem(event, item, true), { disabled: isDefault }),
        menuAction('move', 'Move folder…', <SwapOutlined />, event => openMoveModal(event, item, true), { disabled: isDefault }),
        menuAction('delete', 'Delete folder', <DeleteOutlined />, confirmDelete, { danger: true, disabled: isDefault })
      ]
    : [
        menuAction('open', 'Connect', <PlayCircleOutlined />, () => onOpenBookmark(item)),
        menuAction('edit', 'Edit session', <EditOutlined />, event => editItem(event, item, false)),
        menuAction('duplicate', 'Duplicate session', <CopyOutlined />, event => duplicateItem(event, item)),
        menuAction('move', 'Move to folder…', <SwapOutlined />, event => openMoveModal(event, item, false)),
        menuAction('export', 'Export session…', <ExportOutlined />, () => { window.store.riftTransferRequest = { kind: 'sessions', mode: 'export', ids: [item.id] } }),
        { type: 'divider' },
        menuAction('delete', 'Delete session', <DeleteOutlined />, confirmDelete, { danger: true })
      ]
  const wrapContext = node => workbenchTree
    ? <Dropdown menu={{ items: menu }} trigger={['contextMenu']} onOpenChange={open => { if (open) onContextRow() }} classNames={{ root: 'rift-session-context' }}>{node}</Dropdown>
    : node
  if (!isGroup) {
    return wrapContext(
      <div
        className={`tree-list-row${isHidden ? ' is-hidden' : ''}`}
        style={{ paddingLeft: treeIndentPx(depth) }}
      >
        <TreeListItem {...itemProps} />
        {!workbenchTree && (
          <TreeItemOp
            item={item}
            isGroup={isGroup}
            staticList={staticList}
            del={del}
            openAll={openAll}
            openMoveModal={openMoveModal}
            editItem={editItem}
            addSubCat={addSubCat}
            duplicateItem={duplicateItem}
          />
        )}
      </div>
    )
  }

  // the group row's own left padding comes from .tree-list-row-group (the
  // expander column), so it is one step less than its content offset
  const groupPadding = treeGroupPaddingPx(depth)
  return wrapContext(
    <div
      className={`tree-list-row${isHidden ? ' is-hidden' : ''}`}
      style={{ paddingLeft: groupPadding }}
    >
      <div className='tree-list-row-group'>
        <TreeExpander
          level={parentId}
          group={item}
          hasChildren={groupHasChildren}
          shouldOpen={expanded}
          onExpand={handleExpand}
          onUnExpand={handleUnExpand}
        />
        <TreeListItem {...itemProps} />
        {!workbenchTree && (
          <TreeItemOp
            item={item}
            isGroup={isGroup}
            staticList={staticList}
            del={del}
            openAll={openAll}
            openMoveModal={openMoveModal}
            editItem={editItem}
            addSubCat={addSubCat}
            duplicateItem={duplicateItem}
          />
        )}
      </div>
    </div>
  )
}

export default memo(TreeListRow)
