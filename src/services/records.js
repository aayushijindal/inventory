function recordKey(userId, path) {
  return 'first-accounts:records:' + userId + ':' + path
}

export function readRecords(userId, path) {
  return JSON.parse(localStorage.getItem(recordKey(userId, path)) ?? '[]')
}

export function changeRecords(userId, path, change) {
  const key = recordKey(userId, path)
  const save = () => {
    const records = change(readRecords(userId, path))
    localStorage.setItem(key, JSON.stringify(records))
    return records
  }
  return navigator.locks ? navigator.locks.request(key, save) : Promise.resolve().then(save)
}

export function watchRecords(userId, path, onChange) {
  function handleStorage(event) {
    if (event.key === recordKey(userId, path) || event.key === null) onChange()
  }
  window.addEventListener('storage', handleStorage)
  return () => window.removeEventListener('storage', handleStorage)
}
