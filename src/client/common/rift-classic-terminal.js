import { mergeKeywordPreset } from './keyword-presets'

// Original RiftTerm palette, inspired by classic MobaXterm-style terminals.
// Keep the terminal background independent of the desktop light/dark theme.
export const classicTerminalTheme = Object.freeze({
  background: '#000000',
  foreground: '#d8d8d8',
  cursor: '#7cfc9a',
  cursorAccent: '#000000',
  selectionBackground: '#515865',
  selectionInactiveBackground: '#3e434d',
  selectionForeground: '#ffffff',
  black: '#292929',
  red: '#e06c75',
  green: '#7fc97f',
  yellow: '#d7cf78',
  blue: '#78a8de',
  magenta: '#cf87c9',
  cyan: '#66c4cd',
  white: '#d8d8d8',
  brightBlack: '#858585',
  brightRed: '#ff858b',
  brightGreen: '#9be6a2',
  brightYellow: '#eee99a',
  brightBlue: '#9bc4f3',
  brightMagenta: '#e7a5e0',
  brightCyan: '#98e4ea',
  brightWhite: '#f5f5f5'
})

export const classicTerminalFont = 'Consolas, Liberation Mono, DejaVu Sans Mono, monospace'
const upstreamFont = 'Maple Mono, mono, courier-new, courier, monospace'

export function getClassicTerminalConfig (config) {
  return {
    ...config,
    fontFamily: !config.fontFamily || config.fontFamily === upstreamFont ? classicTerminalFont : config.fontFamily,
    fontSize: !config.fontSize || config.fontSize === 16 ? 13 : config.fontSize,
    copyWhenSelect: config.copyWhenSelect ?? true,
    cursorStyle: 'block',
    cursorBlink: true,
    lineHeight: 1.15,
    keywords: globalThis.window?.store?.workbenchLogColors ? mergeKeywordPreset(config.keywords || [], classicLogPreset) : config.keywords,
    letterSpacing: 0,
    ...globalThis.window?.store?.workbenchPreferences?.classicOverrides,
    riftClassicTerminal: true
  }
}

// A restrained log preset, rather than rewriting the remote shell's prompt.
export const classicLogPreset = {
  name: 'Classic terminal logs',
  keywords: [
    { keyword: '\\b(error|fatal|failed|failure|denied|refused|timeout)\\b', color: 'red' },
    { keyword: '\\b(warning|warn|deprecated|retrying)\\b', color: 'yellow' },
    { keyword: '\\b(success|successful|connected|started|running|done)\\b', color: 'green' },
    { keyword: '\\b(info|information|notice|debug)\\b', color: 'cyan' },
    { keyword: '\\b(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)){3}\\b', color: 'magenta' },
    { keyword: '\\b\\d{2}:\\d{2}:\\d{2}\\b', color: 'cyan' }
  ]
}
