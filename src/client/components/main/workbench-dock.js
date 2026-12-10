// A stable portal host keeps each SSH session's existing SFTP client mounted
// when users switch between the session tree, remote browser and terminals.
export const workbenchSftpDock = document.createElement('div')
workbenchSftpDock.className = 'wb-sftp-host'
export function isWorkbenchSshTab (tab) {
  return !!window.et.workbenchDesktop && !!tab?.host &&
    (['ssh', 'ssh-config'].includes(tab.type) || (!tab.type && !!tab.authType)) &&
    tab.enableSsh !== false && tab.enableSftp !== false
}
