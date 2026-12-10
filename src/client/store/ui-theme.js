/**
 * ui theme functions
 */

import {
  settingMap
} from '../common/constants'
import {
  defaultTheme,
  defaultThemeLight
} from '../common/theme-defaults'

import copy from 'json-deep-copy'
import { setItem } from '../common/safe-local-storage'

export default Store => {
  Store.prototype.setWorkbenchAppearance = function (mode) {
    if (!['dark', 'light'].includes(mode)) return
    window.store.workbenchAppearance = mode
    setItem('workbench-appearance', mode)
  }

  Store.prototype.getUiThemeConfig = function () {
    const { store } = window
    if (window.et.workbenchDesktop) {
      if (store.workbenchAppearance === 'dark') {
        return { ...defaultTheme().uiThemeConfig, main: '#292b2e', 'main-dark': '#202225', 'main-light': '#373a3f', text: '#e6e7ea', 'text-light': '#f4f4f5', 'text-dark': '#a7acb4', primary: '#6fa7da', 'text-disabled': '#777d85', border: '#484c52' }
      }
      return { ...defaultThemeLight().uiThemeConfig, main: '#f6f7f9', 'main-dark': '#e6ebf0', 'main-light': '#ffffff', text: '#263545', 'text-light': '#174c80', 'text-dark': '#63778a', primary: '#286ca7' }
    }
    const theme = store.getSidebarList(settingMap.terminalThemes)
      .find(d => d.id === store.config.theme)
    return theme && theme.uiThemeConfig
      ? copy(theme.uiThemeConfig)
      : defaultTheme().uiThemeConfig
  }
}
