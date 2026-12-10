/**
 * tree list for bookmarks
 */

import { memo } from 'react'
import { FolderFilled, KeyOutlined, CodeOutlined, DesktopOutlined, CloudOutlined, GlobalOutlined, ApiOutlined } from '@ant-design/icons'
import { createTitleTag } from '../../common/create-title'
import classnames from 'classnames'
import highlight from '../common/highlight'
import ItemIcon from '../common/item-icon'
import uid from '../../common/uid'
import { parseSearchKeywords } from '../../common/search-keywords.js'

function areEqual (prevProps, nextProps) {
  const prevSelected = prevProps.selectedItemId === prevProps.item.id
  const nextSelected = nextProps.selectedItemId === nextProps.item.id
  const prevRowSelected = Boolean(prevProps.rowSelected)
  const nextRowSelected = Boolean(nextProps.rowSelected)

  return prevProps.isGroup === nextProps.isGroup &&
    prevProps.parentId === nextProps.parentId &&
    prevProps.staticList === nextProps.staticList &&
    prevProps.keyword === nextProps.keyword &&
    prevProps.indentCapped === nextProps.indentCapped &&
    prevSelected === nextSelected &&
    prevRowSelected === nextRowSelected &&
    prevProps.item.id === nextProps.item.id &&
    prevProps.itemLevel === nextProps.itemLevel &&
    prevProps.itemColor === nextProps.itemColor &&
    prevProps.itemIcon === nextProps.itemIcon &&
    prevProps.itemDescription === nextProps.itemDescription &&
    prevProps.itemLabel === nextProps.itemLabel &&
    prevProps.itemTooltip === nextProps.itemTooltip &&
    prevProps.workbenchTree === nextProps.workbenchTree &&
    prevProps.itemPath === nextProps.itemPath
}

function TreeListItem (props) {
  const onSelect = (e) => {
    props.onSelect(e)
  }

  const onDragOver = e => {
    props.onDragOver(e)
  }

  const onDragStart = e => {
    props.onDragStart(e)
  }

  const onDragEnter = e => {
    props.onDragEnter(e)
  }

  const onDragLeave = e => {
    props.onDragLeave(e)
  }

  const onDrop = e => {
    props.onDrop(e)
  }

  const {
    item,
    isGroup,
    selectedItemId
  } = props
  const cls = classnames(
    {
      selected: selectedItemId === item.id,
      // the keyboard cursor: the row the arrow keys are on, enter acts on it
      'kb-selected': props.rowSelected
    },
    'tree-item',
    {
      'is-category': isGroup,
      level2: item.level === 2
    }
  )
  const WorkbenchIcon = item.workbenchFileOnly || item.enableSsh === false ? FolderFilled : item.type === 'ftp' ? CloudOutlined : item.type === 'web' ? GlobalOutlined : item.type === 'serial' ? ApiOutlined : ['rdp', 'vnc', 'spice'].includes(item.type) ? DesktopOutlined : ['local', 'telnet'].includes(item.type) ? CodeOutlined : KeyOutlined
  const tag = isGroup ? '' : (window.et.workbenchDesktop && !item.icon ? <WorkbenchIcon className='wb-tree-icon' style={{ color: item.type === 'local' ? '#52697d' : '#b78a28' }} /> : createTitleTag(item))
  const colorTag = isGroup && item.color
    ? (
      <span
        className='category-color-tag'
        style={{
          backgroundColor: item.color
        }}
      />
      )
    : null
  // a group shows its icon when it has one, and its colour square otherwise;
  // bookmarks go through createTitleTag above
  const groupTag = isGroup && window.et.workbenchDesktop && !item.icon
    ? <FolderFilled className='wb-tree-icon' style={{ color: '#d3a33c' }} />
    : isGroup && (item.icon || item.color)
      ? (
        <ItemIcon
          icon={item.icon}
          color={item.color}
          size={12}
          fallback={colorTag}
        />
        )
      : null
  const title = props.itemLabel
  // the ancestor path first: with the indent capped, the row's own position in
  // the tree is no longer readable from the left edge alone
  const pathPrefix = props.itemPath ? props.itemPath + ' / ' : ''
  const titleAll = pathPrefix + (props.itemTooltip || title) + (item.description ? ' - ' + item.description : '')
  // depth marker for rows the indent cap has stopped moving right, otherwise a
  // depth-6 row and a depth-9 row look like siblings. A single narrow glyph: it
  // sits in the text line of a panel that is already short of width.
  const depthMark = props.indentCapped
    ? <span className='tree-item-depth-mark'>›</span>
    : null
  const titleHighlight = isGroup
    ? title || 'no title'
    : highlight(
      title,
      parseSearchKeywords(props.keyword).include
    )
  const propsAll = {
    className: cls,
    title: titleAll,
    draggable: true,
    'data-item-id': item.id,
    'data-parent-id': props.parentId,
    'data-is-group': isGroup ? 'true' : 'false',
    onDragOver,
    onDragStart,
    onDragEnter,
    onDragLeave,
    onDrop
  }
  const titleProps = {
    className: 'tree-item-title',
    onClick: onSelect,
    'data-item-id': item.id,
    'data-is-group': isGroup ? 'true' : 'false',
    'data-parent-id': props.parentId
  }
  const key = item.id || uid()
  return (
    <div
      {...propsAll}
      key={key}
    >
      <div
        {...titleProps}
      >
        {depthMark}{isGroup ? groupTag : tag}
        <span className='elli'>{titleHighlight}</span>
      </div>
    </div>
  )
}

export default memo(TreeListItem, areEqual)
