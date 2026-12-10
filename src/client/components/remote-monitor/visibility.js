export function getRemoteMonitorTab (store) {
  return store.tabs.find(tab => tab.id === store.activeTabId) || store.currentTab
}

export function isRemoteShellTab (tab) {
  return !!tab?.host && (!tab.type || ['ssh', 'ssh-config'].includes(tab.type)) && tab.enableSsh !== false && tab.disableRemoteMonitoring !== true
}

export function isRemoteMonitorBarVisible (store) {
  const tab = getRemoteMonitorTab(store)
  // Read the pane explicitly so the Manate observer refreshes the global row
  // when an SSH tab switches between terminal and SFTP views.
  const pane = tab?.pane
  const isSsh = isRemoteShellTab(tab)
  return !!store.config.remoteMonitorBarEnabled &&
    !!isSsh &&
    tab.disableRemoteMonitoring !== true &&
    pane !== undefined &&
    !store.showModal &&
    (globalThis.window?.et?.workbenchDesktop || !(store.rightPanelVisible && store.rightPanelTab === 'info'))
}
