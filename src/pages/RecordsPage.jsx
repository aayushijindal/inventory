import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useSession } from '../context/session'
import { changeRecords, readRecords, watchRecords } from '../services/records'
import { apiMessage, djangoEnabled } from '../services/api'
import { apiField, deleteRemote, getRemote, listRemote, saveRemote } from '../services/djangoRecords'
import RecordForm from '../components/records/RecordForm'

function formatCell(value, field) {
  if (value == null || value === '') return '—'
  if (field.type === 'number') return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })
  if (field.type === 'date') return value.split('-').reverse().join('/')
  return value
}

function RecordDialog({ path, dialog, schema, userId, onSave, onRemove, onClose, busy, error, fieldErrors }) {
  const element = useRef(null)
  useEffect(() => {
    const dialogElement = element.current
    dialogElement.showModal()
    return () => { if (dialogElement.open) dialogElement.close() }
  }, [])

  return (
    <dialog className={'record-dialog' + (dialog.mode === 'delete' ? ' delete-dialog' : '')} ref={element}
      aria-labelledby="dialog-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
      {dialog.mode === 'delete' ? (
        <>
          <div className="record-dialog-header">
            <h2 id="dialog-title">Delete record</h2>
            <button type="button" className="record-icon" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={20} aria-hidden="true" /></button>
          </div>
          <div className="record-dialog-body">
            <p>Delete this {schema.name.toLowerCase()}? This action is permanent.</p>
            {error && <p className="form-error" role="alert">{error}</p>}
          </div>
          <div className="record-dialog-footer">
            <button type="button" className="action-button" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className="action-button danger" onClick={onRemove} disabled={busy}>{busy ? 'Deleting…' : 'Delete record'}</button>
          </div>
        </>
      ) : <RecordForm path={path} schema={schema} userId={userId} mode={dialog.mode} record={dialog.record} onSave={onSave} onClose={onClose} busy={busy} error={error} fieldErrors={fieldErrors} />}
    </dialog>
  )
}

export default function RecordsPage({ path, schema }) {
  const { user } = useSession()
  const [records, setRecords] = useState([])
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [loading, setLoading] = useState(djangoEnabled)
  const [opening, setOpening] = useState(false)
  const [actionError, setActionError] = useState('')
  const [count, setCount] = useState(0)
  const [reload, setReload] = useState(0)
  const searchTerm = query.trim()
  const ordering = sort ? (sort.direction < 0 ? '-' : '') + apiField(path, sort.field.id) : undefined

  useEffect(() => {
    if (!djangoEnabled) return
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    const timer = setTimeout(async () => {
      try {
        const { count, records } = await listRemote(path, schema, { search: searchTerm, ordering, page, pageSize }, controller.signal)
        if (controller.signal.aborted) return
        setRecords(records)
        setCount(count)
      } catch (error) {
        if (controller.signal.aborted) return
        if (error.response?.status === 404 && page > 1) {
          setPage((previous) => Math.max(1, previous - 1))
        } else {
          setLoadError(apiMessage(error, 'Could not load records.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [path, schema, searchTerm, ordering, page, pageSize, reload, user.id])

  useEffect(() => {
    if (djangoEnabled) return
    function load() {
      try {
        setRecords(readRecords(user.id, path))
        setLoadError('')
      } catch {
        setLoadError('Saved records could not be loaded from this browser.')
      }
    }
    load()
    return watchRecords(user.id, path, load)
  }, [path, user.id])

  const fields = schema.before.flatMap(({ fields }) => fields)
  const columns = schema.columns.map((id) => fields.find((field) => field.id === id))
  const localSearch = searchTerm.toLowerCase()
  const filtered = djangoEnabled ? records : records.filter((record) => !localSearch || fields.some((field) =>
    String(record[field.id] ?? '').toLowerCase().includes(localSearch) ||
    formatCell(record[field.id], field).toLowerCase().includes(localSearch),
  ) || record.rows?.some((row) => row.item.toLowerCase().includes(localSearch)))
  if (sort && !djangoEnabled) {
    filtered.sort((left, right) => {
      const a = left[sort.field.id] ?? ''
      const b = right[sort.field.id] ?? ''
      const order = sort.field.type === 'number' ? Number(a) - Number(b) : a.localeCompare(b, undefined, { numeric: true })
      return order * sort.direction
    })
  }
  const total = djangoEnabled ? count : filtered.length
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = djangoEnabled ? page : Math.min(page, pages)
  const start = (currentPage - 1) * pageSize
  const visible = djangoEnabled ? (loading || loadError ? [] : records) : filtered.slice(start, start + pageSize)

  async function open(mode, record) {
    setError('')
    setFieldErrors({})
    setActionError('')
    setNotice('')
    if (djangoEnabled && (mode === 'view' || mode === 'edit')) {
      setOpening(true)
      try {
        record = await getRemote(path, schema, record.id)
      } catch (error) {
        setActionError(apiMessage(error, 'Could not load the selected record.'))
        return
      } finally {
        setOpening(false)
      }
    }
    setDialog({ mode, record })
  }

  async function commitRemote(action, message) {
    setBusy(true)
    setError('')
    setFieldErrors({})
    try {
      await action()
      setDialog(null)
      setNotice(message)
      setReload((previous) => previous + 1)
    } catch (error) {
      const fallback = dialog.mode === 'edit' && error.response?.status === 409
        ? 'This record changed. Close the form and reopen it to load the current version.'
        : 'Could not complete the request. Check the list before retrying if the connection dropped.'
      setError(apiMessage(error, fallback))
      setFieldErrors(error.response?.data?.errors ?? {})
    } finally {
      setBusy(false)
    }
  }

  async function commit(change, message) {
    setBusy(true)
    setError('')
    try {
      const updated = await changeRecords(user.id, path, change)
      setRecords(updated)
      setDialog(null)
      setNotice(message)
    } catch (error) {
      setError(error.message === 'Record changed' ? 'This record changed in another tab. Close this dialog and reopen the record.' : 'The record could not be saved to this browser.')
    } finally {
      setBusy(false)
    }
  }

  function save(values) {
    if (djangoEnabled) return commitRemote(() => saveRemote(path, schema, values, dialog.record), dialog.record ? 'Record updated.' : 'Record added.')
    if (dialog.mode === 'create') {
      const record = { ...values, id: crypto.randomUUID(), revision: crypto.randomUUID() }
      return commit((current) => [record, ...current], 'Record added.')
    }
    const previous = dialog.record
    return commit((current) => {
      if (!current.some(({ id, revision }) => id === previous.id && revision === previous.revision)) throw new Error('Record changed')
      return current.map((record) => record.id === previous.id ? { ...record, ...values, revision: crypto.randomUUID() } : record)
    }, 'Record updated.')
  }

  function remove() {
    if (djangoEnabled) return commitRemote(() => deleteRemote(path, dialog.record.id), 'Record deleted.')
    const previous = dialog.record
    return commit((current) => {
      if (!current.some(({ id, revision }) => id === previous.id && revision === previous.revision)) throw new Error('Record changed')
      return current.filter(({ id }) => id !== previous.id)
    }, 'Record deleted.')
  }

  return (
    <section className="content-card records-card" aria-label={schema.name + ' records'}>
      <div className="records-toolbar">
        <label className="record-search"><Search size={17} aria-hidden="true" /><input aria-label="Search records" placeholder="Search records…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label>
        <button type="button" className="action-button primary" onClick={() => open('create')} disabled={opening || Boolean(loadError)}><Plus size={17} aria-hidden="true" /> Add {schema.name.toLowerCase()}</button>
      </div>
      {loadError && <div className="record-notice form-error" role="alert">{loadError} {djangoEnabled && <button type="button" className="action-button" onClick={() => setReload((previous) => previous + 1)}>Retry</button>}</div>}
      {actionError && <p className="record-notice form-error" role="alert">{actionError}</p>}
      {opening && <p className="record-notice" role="status">Loading record…</p>}
      {notice && <p className="record-notice" role="status">{notice}</p>}
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr>
            {columns.map((field) => (
              <th key={field.id} scope="col" className={field.type === 'number' ? 'numeric' : undefined}
                aria-sort={sort?.field.id === field.id ? sort.direction === 1 ? 'ascending' : 'descending' : undefined}>
                <button type="button" onClick={() => { setSort({ field, direction: sort?.field.id === field.id ? -sort.direction : 1 }); setPage(1) }}>
                  {field.label}{sort?.field.id === field.id && (sort.direction === 1 ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />)}
                </button>
              </th>
            ))}
            <th scope="col" className="numeric">Actions</th>
          </tr></thead>
          <tbody>
            {visible.map((record) => (
              <tr key={record.id}>
                {columns.map((field) => <td key={field.id} className={field.type === 'number' ? 'numeric' : undefined}>{formatCell(record.labels?.[field.id] ?? record[field.id], field)}</td>)}
                <td>
                  <div className="record-actions">
                    <button type="button" className="record-icon" aria-label="View record" title="View" disabled={opening} onClick={() => open('view', record)}><Eye size={16} aria-hidden="true" /></button>
                    <button type="button" className="record-icon" aria-label="Edit record" title="Edit" disabled={opening} onClick={() => open('edit', record)}><Pencil size={16} aria-hidden="true" /></button>
                    <button type="button" className="record-icon danger-text" aria-label="Delete record" title="Delete" disabled={opening} onClick={() => open('delete', record)}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!visible.length && !loadError && <tr><td className="empty-records" colSpan={columns.length + 1}>{loading ? 'Loading records…' : searchTerm ? 'No matching records.' : 'No records yet.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="records-pagination">
        <span>{loading || loadError ? '' : total ? (start + 1) + '–' + (start + visible.length) + ' of ' + total : '0 records'}</span>
        <div>
          <label>Rows per page <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option>20</option><option>50</option><option>100</option></select></label>
          <button type="button" className="record-icon" aria-label="Previous page" disabled={loading || currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" className="record-icon" aria-label="Next page" disabled={loading || currentPage >= pages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
      {dialog && <RecordDialog path={path} dialog={dialog} schema={schema} userId={user.id} busy={busy} error={error} fieldErrors={fieldErrors} onSave={save} onRemove={remove} onClose={() => setDialog(null)} />}
    </section>
  )
}
