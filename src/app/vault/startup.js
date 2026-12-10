/* global document */
const form = document.getElementById('master-form')
const password = document.getElementById('password')
const confirmation = document.getElementById('confirmation')
const submit = document.getElementById('submit')
const error = document.getElementById('error')
let setup = false
let busy = false
window.riftMaster.status().then(status => {
  setup = status.setup
  if (setup) {
    document.getElementById('subtitle').textContent = 'Create master password'
    document.getElementById('description').textContent = 'Choose a master password to encrypt saved sessions and credentials. Existing saved sessions will be preserved and migrated.'
    document.getElementById('confirmation-row').hidden = false
    confirmation.required = true
    password.minLength = 12
    submit.textContent = 'Create & unlock'
  }
  if (status.systemAvailable) {
    document.getElementById('description').textContent = setup
      ? 'Choose your master password once. The system keyring will unlock saved sessions on this device. Password management still requires your master password.'
      : 'Enter your existing master password once to enable automatic startup unlock using the system keyring.'
  } else {
    document.getElementById('description').textContent = setup
      ? 'Choose a master password to protect saved sessions and passwords. The secure system keyring is unavailable, so startup will require this password.'
      : 'The secure system keyring cannot unlock this profile. Enter your master password to continue.'
  }
  password.focus()
}).catch(() => { error.textContent = 'Could not initialize the vault.' })
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (busy) return
  busy = true
  submit.disabled = true
  error.textContent = ''
  try {
    const result = await window.riftMaster.unlock(password.value, setup ? confirmation.value : undefined)
    if (!result.ok) error.textContent = result.error
  } catch { error.textContent = 'Could not unlock the vault.' } finally {
    password.value = ''
    confirmation.value = ''
    busy = false
    submit.disabled = false
    password.focus()
  }
})
