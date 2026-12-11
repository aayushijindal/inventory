import { useEffect, useId, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react'
import { lineFields } from '../../constants/records'
import { readRecords } from '../../services/records'
import { djangoEnabled } from '../../services/api'
import { apiField, isRelation, searchOptions } from '../../services/djangoRecords'

const decimal = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const isRequired = (field) => Boolean(field.required || (djangoEnabled && field.apiRequired))
function lineAmount(row) {
  const quantityThousandths = Math.round(Number(row.quantity || 0) * 1000)
  const rateCents = Math.round(Number(row.rate || 0) * 100)
  return Math.round(quantityThousandths * rateCents / 1000) / 100
}

function newLine() {
  return { clientId: crypto.randomUUID(), pieces: '0' }
}

function RelationPicker({ input, field, label, selectedLabel, invalid }) {
  const [search, setSearch] = useState('')
  const [options, setOptions] = useState([])
  const [status, setStatus] = useState('Loading choices…')
  const [selection, setSelection] = useState({ id: input.value, name: selectedLabel })
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchOptions(field.source, search.trim(), controller.signal).then((results) => {
        if (!controller.signal.aborted) {
          setOptions(results)
          setStatus(results.length ? '' : 'No matching choices.')
        }
      }).catch(() => {
        if (!controller.signal.aborted) setStatus('Could not load choices.')
      })
    }, 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [field.source, search])
  return (
    <>
      <input type="search" aria-label={'Search ' + label} placeholder="Search choices…" value={search}
        onChange={(event) => { setSearch(event.target.value); setStatus('Loading choices…') }} />
      <select {...input} aria-invalid={invalid} onChange={(event) => {
        const { value, selectedOptions } = event.target
        setSelection({ id: value, name: selectedOptions[0]?.textContent })
        input.onChange(event)
      }}>
        <option value="">Select…</option>
        {input.value && !options.some(({ id }) => id === input.value) && (
          <option value={input.value}>{(selection.id === input.value && selection.name) || input.value}</option>
        )}
        {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      {status && <small role="status">{status}</small>}
    </>
  )
}

function today() {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function Field({ field, value, onChange, choices, label, readOnly, inline, selectedLabel, errors }) {
  const id = useId()
  const message = Array.isArray(errors) ? errors.join(' ') : typeof errors === 'string' ? errors : ''
  const input = {
    id,
    value: value ?? '',
    onChange: (event) => onChange(event.target.value),
    required: isRequired(field),
    'aria-label': inline ? label : undefined,
    'aria-invalid': message ? true : undefined,
    'aria-describedby': message ? id + '-error' : undefined,
  }
  const list = choices[field.source]

  if (readOnly) {
    const displayValue = field.type === 'number' && value !== '' && value != null ? Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 }) : selectedLabel || value
    return inline ? (displayValue ?? '—') : <div className="record-field"><span>{label}</span><p>{displayValue || displayValue === 0 ? displayValue : '—'}</p></div>
  }

  return (
    <div className={'record-field' + (field.type === 'textarea' ? ' field-wide' : '')}>
      {!inline && <label htmlFor={id}>{label}{isRequired(field) && <span aria-hidden="true"> *</span>}</label>}
      {djangoEnabled && isRelation(field) ? (
        <RelationPicker input={input} field={field} label={label} selectedLabel={selectedLabel} invalid={input['aria-invalid']} />
      ) : field.options ? (
        <select {...input}>
          <option value="">Select…</option>
          {field.options.map((option) => <option key={option}>{option}</option>)}
        </select>
      ) : field.type === 'textarea' ? <textarea {...input} rows={field.rows ?? 2} /> : (
        <input {...input} type={field.type || 'text'} min={field.min} step={field.step} list={list?.length ? id + '-choices' : undefined} />
      )}
      {list?.length > 0 && <datalist id={id + '-choices'}>{list.map((name) => <option key={name} value={name} />)}</datalist>}
      {message && <small className="form-error" id={id + '-error'}>{message}</small>}
    </div>
  )
}

export default function RecordForm({ path, schema, userId, mode, record, onSave, onClose, busy, error, fieldErrors }) {
  const readOnly = mode === 'view'
  const [draft, setDraft] = useState(() => record ?? { date: today() })
  const [rows, setRows] = useState(() => record?.rows ?? (schema.lines ? [newLine()] : []))
  const [choices] = useState(() => djangoEnabled ? {} : Object.fromEntries(
    ['/master/accounts', '/master/groups', '/master/item'].map((path) => {
      try {
        return [path, [...new Set(readRecords(userId, path).map(({ name }) => name).filter(Boolean))].sort()]
      } catch {
        return [path, []]
      }
    }),
  ))
  const [formError, setFormError] = useState('')

  function updateRow(rowId, id, value) {
    setRows((previous) => previous.map((row) => (row.id ?? row.clientId) === rowId ? { ...row, [id]: value } : row))
  }

  function moveRow(index, offset) {
    setRows((previous) => {
      const next = [...previous]
      const [row] = next.splice(index, 1)
      next.splice(index + offset, 0, row)
      return next
    })
  }

  function renderSection({ title, fields }) {
    return (
      <fieldset className="record-section" key={title}>
        <legend>{title}</legend>
        <div className="field-grid">
          {fields.map((field) => (
            <Field key={field.id} field={field} label={field.label} value={draft[field.id]} choices={choices} readOnly={readOnly}
              selectedLabel={draft.labels?.[field.id]} errors={fieldErrors?.[apiField(path, field.id)]}
              onChange={(value) => setDraft((previous) => ({ ...previous, [field.id]: value }))} />
          ))}
        </div>
      </fieldset>
    )
  }

  function submit(event) {
    event.preventDefault()
    const fields = [...schema.before, ...(schema.after ?? [])].flatMap((group) => group.fields)
    const values = Object.fromEntries(fields.map(({ id }) => [id, (draft[id] ?? '').trim()]))
    if (fields.some((field) => isRequired(field) && !values[field.id])) {
      setFormError('Complete all required fields.')
      return
    }
    if (schema.lines && (!rows.length || rows.some((row) => !row.item?.trim()))) {
      setFormError('Add at least one item row and enter an item name for each row.')
      return
    }
    setFormError('')
    if (schema.lines) values.rows = rows.map((row) => ({ ...row, item: row.item.trim(), size: row.size?.trim() ?? '' }))
    onSave(values)
  }

  return (
    <form onSubmit={submit} className="record-form">
      <div className="record-dialog-header">
        <h2 id="dialog-title">{mode === 'create' ? 'Add' : mode === 'edit' ? 'Edit' : 'View'} {schema.name.toLowerCase()}</h2>
        <button type="button" className="record-icon" onClick={onClose} disabled={busy} aria-label="Close dialog"><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="record-dialog-body">
        {schema.before.map(renderSection)}
        {schema.lines && (
          <section className="record-lines" aria-labelledby="line-heading">
            <div className="line-heading">
              <h3 id="line-heading">Items</h3>
              {!readOnly && <button type="button" className="action-button" onClick={() => setRows((previous) => [...previous, newLine()])}><Plus size={16} aria-hidden="true" /> Add row</button>}
            </div>
            <div className="table-scroll">
              <table className="data-table line-table">
                <thead><tr><th scope="col">Sr</th>{lineFields.map(({ id, label }) => <th scope="col" key={id}>{label}</th>)}<th scope="col" className="numeric">Amount</th>{!readOnly && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.id ?? row.clientId}>
                      <td>{index + 1}</td>
                      {lineFields.map((field) => (
                        <td key={field.id}><Field field={field} value={row[field.id]} choices={choices} label={field.label + ', row ' + (index + 1)} inline readOnly={readOnly}
                          selectedLabel={row.labels?.[field.id]} errors={fieldErrors?.rows?.[index]?.[apiField(path, field.id)]}
                          onChange={(value) => updateRow(row.id ?? row.clientId, field.id, value)} /></td>
                      ))}
                      <td className="numeric">{decimal.format(readOnly && row.amount != null ? row.amount : lineAmount(row))}</td>
                      {!readOnly && <td><div className="record-actions">
                        <button type="button" className="record-icon" aria-label={'Move row ' + (index + 1) + ' up'} disabled={index === 0} onClick={() => moveRow(index, -1)}><ArrowUp size={15} aria-hidden="true" /></button>
                        <button type="button" className="record-icon" aria-label={'Move row ' + (index + 1) + ' down'} disabled={index === rows.length - 1} onClick={() => moveRow(index, 1)}><ArrowDown size={15} aria-hidden="true" /></button>
                        <button type="button" className="record-icon danger-text" aria-label={'Delete row ' + (index + 1)} onClick={() => setRows((previous) => previous.filter((line) => line !== row))}><Trash2 size={16} aria-hidden="true" /></button>
                      </div></td>}
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={readOnly ? 8 : 9}>No item rows.</td></tr>}
                </tbody>
                <tfoot><tr><th scope="row" colSpan={7}>Items subtotal</th><td className="numeric">{decimal.format((readOnly && record?.itemsSubtotal != null) ? record.itemsSubtotal : rows.reduce((total, row) => total + lineAmount(row), 0))}</td>{!readOnly && <td />}</tr></tfoot>
              </table>
            </div>
          </section>
        )}
        {schema.after?.map(renderSection)}
        {(error || formError) && <p className="form-error" role="alert">{error || formError}</p>}
      </div>
      <div className="record-dialog-footer">
        <button type="button" className="action-button" onClick={onClose} disabled={busy}>{readOnly ? 'Close' : 'Cancel'}</button>
        {!readOnly && <button type="submit" className="action-button primary" disabled={busy}>{busy ? 'Saving…' : 'Save record'}</button>}
      </div>
    </form>
  )
}
