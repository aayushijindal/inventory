import { api } from './api'
import { lineFields } from '../constants/records'

const resources = {
  '/master/groups': '/master/groups',
  '/master/accounts': '/master/accounts',
  '/master/item': '/master/items',
  '/entry/cash-entry': '/entries/cash',
  '/entry/sales': '/entries/sales',
  '/entry/purchase': '/entries/purchases',
  '/entry/sauda-prch': '/entries/sauda-purchases',
  '/entry/sauda-sale': '/entries/sauda-sales',
  '/entry/j-v-entry': '/entries/journals',
  '/entry/job-rec': '/entries/job-receipts',
  '/entry/job-issue': '/entries/job-issues',
  '/entry/production': '/entries/production',
  '/entry/ingot-recd': '/entries/ingot-receipts',
  '/entry/ingot-desp': '/entries/ingot-dispatches',
}

const keys = {
  estimate: 'estimate_number',
  party: 'party_account',
  book: 'book_account',
  vehicle: 'vehicle_number',
  gst: 'gst_percentage',
  tcs: 'tcs_other_percentage',
  tds: 'tds_percentage',
  postage: 'postage_tempo',
  person: 'contact_person',
  openingCash: 'opening_cash_balance',
  openingRtgs: 'opening_rtgs_balance',
  roundCash: 'cash_rounding',
  roundCashDirection: 'cash_rounding_direction',
  roundRtgs: 'rtgs_rounding',
  roundRtgsDirection: 'rtgs_rounding_direction',
  roundQuantity: 'rounding_quantity',
  roundDate: 'rounding_date',
  cashDirection: 'cash_rounding_direction',
  rtgsDirection: 'rtgs_rounding_direction',
  saleDifference: 'sales_difference_rate',
  purchaseDifference: 'purchase_difference_rate',
  kind: 'direction',
  bundlePerKg: 'bnd_kg',
  shortPercent: 'short_percentage',
  remark2: 'remark2',
}

export function apiField(path, id) {
  if (path === '/entry/cash-entry' && id === 'name') return 'party_account'
  if (path === '/entry/cash-entry' && id === 'book') return 'cash_bank_account'
  if (path.startsWith('/entry/ingot-') && id === 'remark') return 'remark1'
  return keys[id] ?? id.replace(/[A-Z0-9]/g, (char) => '_' + char.toLowerCase())
}

export function isRelation(field) {
  return Boolean(field.source) && !['issueTo', 'jobber'].includes(field.id)
}

function fieldsFor(schema) {
  return [...schema.before, ...(schema.after ?? [])].flatMap(({ fields }) => fields)
}

function fromFields(path, fields, data) {
  const record = {}
  const labels = {}
  for (const field of fields) {
    const key = apiField(path, field.id)
    const value = data[key]
    const text = value == null ? '' : String(value)
    record[field.id] = field.options?.find((option) => option.toLowerCase() === text.toLowerCase()) ?? text
    if (isRelation(field) && value != null) labels[field.id] = data[key + '_name'] ?? data[key.replace(/_account$/, '') + '_name']
  }
  return { ...record, labels }
}

function fromRecord(path, schema, data) {
  return {
    ...fromFields(path, fieldsFor(schema), data),
    id: data.id,
    version: data.version,
    itemsSubtotal: data.items_subtotal,
    ...(data.rows && {
      rows: data.rows.map((row) => ({
        ...fromFields(path, lineFields, row),
        id: row.id,
        amount: row.amount,
      })),
    }),
  }
}

function toFields(path, fields, record, creating) {
  const pairs = []
  for (const field of fields) {
    const value = record[field.id] ?? ''
    const key = apiField(path, field.id)
    if (creating && value === '' && !field.required && !field.apiRequired) continue
    if (isRelation(field) || field.type === 'date') {
      pairs.push([key, value || null])
    } else if (field.type === 'number') {
      pairs.push([key, field.step === '1' ? Number(value) : decimalString(value || '0', field.step.split('.')[1].length)])
    } else {
      const lowercaseChoice = field.options && (key === 'direction' || key.endsWith('_direction'))
      pairs.push([key, lowercaseChoice ? value.toLowerCase() : value])
    }
  }
  return Object.fromEntries(pairs)
}

function decimalString(value, places) {
  const parts = /^(-?\d*)(?:\.(\d+))?$/.exec(value)
  if (!parts) return Number(value).toFixed(places)
  const whole = parts[1] === '-' ? '-0' : parts[1] || '0'
  return whole + '.' + (parts[2] ?? '').padEnd(places, '0')
}

export async function listRemote(path, schema, params, signal) {
  const { data } = await api.get(resources[path], { params, signal })
  return { count: data.count, records: data.results.map((row) => fromRecord(path, schema, row)) }
}

export async function getRemote(path, schema, id, signal) {
  const { data } = await api.get(resources[path] + '/' + encodeURIComponent(id), { signal })
  return fromRecord(path, schema, data)
}

export async function saveRemote(path, schema, values, previous) {
  const fields = fieldsFor(schema).filter(({ id }) => !previous || (values[id] ?? '') !== (previous[id] ?? ''))
  const payload = toFields(path, fields, values, !previous)
  if (schema.lines) {
    payload.rows = values.rows.map((row) => ({
      ...toFields(path, lineFields, row, row.id == null),
      ...(row.id != null && { id: row.id }),
    }))
  }
  if (previous) {
    payload.version = previous.version
    await api.patch(resources[path] + '/' + encodeURIComponent(previous.id), payload)
  } else {
    await api.post(resources[path], payload)
  }
}

export async function deleteRemote(path, id) {
  await api.delete(resources[path] + '/' + encodeURIComponent(id))
}

export async function searchOptions(path, search, signal) {
  const { data } = await api.get(resources[path], { params: { search, pageSize: 20 }, signal })
  return data.results.map(({ id, name }) => ({ id: String(id), name }))
}
