import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useSession } from '../context/session'
import { changeRecords, readRecords, watchRecords } from '../services/records'
import RecordForm from '../components/records/RecordForm'

function formatCell(value, field) {
  if (value == null || value === '') return '—'
  if (field.type === 'number') return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })
  if (field.type === 'date') return value.split('-').reverse().join('/')
  return value
}

function RecordDialog({ dialog, schema, userId, onSave, onRemove, onClose, busy, error }) {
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
      ) : <RecordForm schema={schema} userId={userId} mode={dialog.mode} record={dialog.record} onSave={onSave} onClose={onClose} busy={busy} error={error} />}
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

  useEffect(() => {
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
  const searchTerm = query.trim().toLowerCase()
  const filtered = records.filter((record) => !searchTerm || fields.some((field) =>
    String(record[field.id] ?? '').toLowerCase().includes(searchTerm) ||
    formatCell(record[field.id], field).toLowerCase().includes(searchTerm),
  ) || record.rows?.some((row) => row.item.toLowerCase().includes(searchTerm)))
  if (sort) {
    filtered.sort((left, right) => {
      const a = left[sort.field.id] ?? ''
      const b = right[sort.field.id] ?? ''
      const order = sort.field.type === 'number' ? Number(a) - Number(b) : a.localeCompare(b, undefined, { numeric: true })
      return order * sort.direction
    })
  }
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pages)
  const start = (currentPage - 1) * pageSize
  const visible = filtered.slice(start, start + pageSize)

  function open(mode, record) {
    setError('')
    setNotice('')
    setDialog({ mode, record })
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
        <button type="button" className="action-button primary" onClick={() => open('create')} disabled={Boolean(loadError)}><Plus size={17} aria-hidden="true" /> Add {schema.name.toLowerCase()}</button>
      </div>
      {loadError && <p className="record-notice form-error" role="alert">{loadError}</p>}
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
                {columns.map((field) => <td key={field.id} className={field.type === 'number' ? 'numeric' : undefined}>{formatCell(record[field.id], field)}</td>)}
                <td>
                  <div className="record-actions">
                    <button type="button" className="record-icon" aria-label="View record" title="View" onClick={() => open('view', record)}><Eye size={16} aria-hidden="true" /></button>
                    <button type="button" className="record-icon" aria-label="Edit record" title="Edit" onClick={() => open('edit', record)}><Pencil size={16} aria-hidden="true" /></button>
                    <button type="button" className="record-icon danger-text" aria-label="Delete record" title="Delete" onClick={() => open('delete', record)}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!visible.length && <tr><td className="empty-records" colSpan={columns.length + 1}>{searchTerm ? 'No matching records.' : 'No records yet.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="records-pagination">
        <span>{filtered.length ? (start + 1) + '–' + (start + visible.length) + ' of ' + filtered.length : '0 records'}</span>
        <div>
          <label>Rows per page <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option>20</option><option>50</option><option>100</option></select></label>
          <button type="button" className="record-icon" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" className="record-icon" aria-label="Next page" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
      {dialog && <RecordDialog dialog={dialog} schema={schema} userId={user.id} busy={busy} error={error} onSave={save} onRemove={remove} onClose={() => setDialog(null)} />}
    </section>
  )
}
