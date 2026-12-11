import { itemPath } from './modules'

const field = (id, label, options = {}) => ({ id, label, ...options })
const required = (id, label, options = {}) => field(id, label, { required: true, ...options })
const number = (id, label, step = '0.01') => field(id, label, { type: 'number', step })
const select = (id, label, options, isRequired = false) => field(id, label, { options, required: isRequired })
const direction = (id, label) => select(id, label, ['Credit', 'Debit'])
const section = (title, fields) => ({ title, fields })
const choice = (id, label, source) => required(id, label, { source })
const date = required('date', 'Date', { type: 'date' })
const quantity = required('quantity', 'Quantity', { type: 'number', min: 0, step: '0.001' })
const item = choice('item', 'Item', '/master/item')
const documentNumber = field('documentNumber', 'Document no.', { apiRequired: true })
const remark = field('remark', 'Remark', { type: 'textarea' })

export const lineFields = [
  choice('item', 'Item name', '/master/item'),
  field('size', 'Sizes'),
  required('pieces', 'Pcs', { type: 'number', min: 0, step: '1' }),
  quantity,
  number('baseRate', 'B. Rate'),
  required('rate', 'Rate', { type: 'number', step: '0.01' }),
]

const transactions = Object.fromEntries([
  ['sales', 'Sales entry'], ['purchase', 'Purchase entry'],
  ['job-rec', 'Job receipt'], ['job-issue', 'Job issue'],
].map(([id, name]) => ['/entry/' + id, {
  name,
  lines: true,
  columns: ['date', 'estimate', 'party', 'book'],
  before: [section('Entry details', [
    date, field('estimate', 'Esti. No.', { apiRequired: true }), number('creditDays', 'Credit days', '1'),
    choice('party', 'Party', '/master/accounts'), field('book', 'Book', { source: '/master/accounts', apiRequired: true }),
  ])],
  after: [
    section('Transport and billing', [
      field('marka', 'Marka'), field('transport', 'Transport'), field('vehicle', 'Vehicle no.'),
      field('lrNumber', 'LR no.'), field('billNumber', 'Bill no.'), number('lrAmount', 'LR amount'),
    ]),
    section('Charges and totals', [
      number('packing', 'Packing'), number('gst', 'GST %'), number('tcs', 'TCS / Other %'),
      number('tds', 'TDS %'), number('postage', 'Postage / Tempo'), number('netRtgs', 'Net RTGS'),
      number('netDiff', 'Net DIFF'), number('total', 'Total'),
    ]),
  ],
}]))

const sauda = Object.fromEntries([
  ['sauda-prch', 'Sauda purchase entry'], ['sauda-sale', 'Sauda sales entry'],
].map(([id, name]) => ['/entry/' + id, {
  name,
  columns: ['date', 'saudaNumber', 'party', 'item', 'quantity', 'amount'],
  before: [
    section('Sauda details', [
      date, required('saudaNumber', 'Sauda no.'), choice('party', 'Party', '/master/accounts'),
    ]),
    section('Item and pricing', [
      item, quantity, number('rate', 'Rate'), number('amount', 'Amount'),
      number('bundlePerKg', 'Bnd / Kg', '0.001'), remark,
    ]),
  ],
}]))

const ingot = Object.fromEntries([
  ['ingot-recd', 'Ingot receipt entry'], ['ingot-desp', 'Ingot dispatch entry'],
].map(([id, name]) => ['/entry/' + id, {
  name,
  columns: ['date', 'documentNumber', 'jobber', 'item', 'quantity', 'amount'],
  before: [
    section('Document details', [date, documentNumber, choice('jobber', 'Jobber', '/master/accounts')]),
    section('Ingot details', [
      item, quantity, number('shortPercent', 'Short %', '0.01'),
      number('pieces', 'Pcs', '1'), field('section', 'Section'),
      number('rate', 'Rate'), number('amount', 'Amount'),
    ]),
    section('Remarks', [remark, field('remark2', 'Remark 2', { type: 'textarea' })]),
  ],
}]))

const records = {
  '/master/accounts': {
    name: 'Account',
    columns: ['name', 'group', 'type', 'mobile'],
    before: [
      section('Account details', [
        required('name', 'Name'), field('address', 'Address', { type: 'textarea' }),
        field('mobile', 'Mobile', { type: 'tel' }), field('person', 'Contact person'),
        choice('group', 'Group', '/master/groups'), field('type', 'Type'),
      ]),
      section('Opening balances and rounding', [
        number('openingCash', 'Opening balance · Cash'), direction('openingCashDirection', 'Cash Dr / Cr'),
        number('openingRtgs', 'Opening balance · RTGS'), direction('openingRtgsDirection', 'RTGS Dr / Cr'),
        number('roundCash', 'Round · Cash'), direction('roundCashDirection', 'Round cash Dr / Cr'),
        number('roundRtgs', 'Round · RTGS'), direction('roundRtgsDirection', 'Round RTGS Dr / Cr'),
        number('roundQuantity', 'Round · Quantity', '0.001'), field('roundDate', 'Round date', { type: 'date' }),
        field('transport', 'Transport'), field('marka', 'Marka'),
      ]),
    ],
  },
  '/master/groups': {
    name: 'Group',
    columns: ['name', 'type', 'annexNumber'],
    before: [section('Group details', [
      required('name', 'Name'), select('type', 'Type', ['Assets', 'Liabilities', 'Trading', 'P & L'], true),
      number('annexNumber', 'Annex no.', '1'),
    ])],
  },
  '/master/item': {
    name: 'Item',
    columns: ['name', 'openingStock', 'pieces', 'rate'],
    before: [
      section('Item details', [required('name', 'Item name'), field('description', 'Description')]),
      section('Opening stock and rates', [
        number('openingStock', 'Opening stock', '0.001'), number('pieces', 'Pcs', '1'),
        number('rate', 'Rate'), number('saleDifference', 'Difference rate · Sale'),
        number('purchaseDifference', 'Difference rate · Purchase'),
      ]),
    ],
  },
  '/entry/cash-entry': {
    name: 'Receipt / payment entry',
    columns: ['date', 'name', 'kind', 'amount'],
    before: [
      section('Receipt / payment details', [
        date, choice('name', 'Name', '/master/accounts'), field('book', 'Cash / Bank account', { source: '/master/accounts', apiRequired: true }),
        number('closingBalance', 'Closing balance'), required('amount', 'Amount', { type: 'number', step: '0.01', min: 0 }),
        select('kind', 'Receipt / Payment', ['Receipt', 'Payment'], true), field('remark', 'Remark', { type: 'textarea' }),
      ]),
      section('Kasar and rounding', [
        number('kasar', 'Kasar'), field('roundDate', 'Round date', { type: 'date' }),
        number('roundCash', 'Round amount · Cash'), direction('cashDirection', 'Cash C / D'),
        number('roundRtgs', 'Round amount · RTGS'), direction('rtgsDirection', 'RTGS C / D'),
      ]),
    ],
  },
  '/entry/j-v-entry': {
    name: 'Journal entry',
    columns: ['date', 'cb', 'debitAccount', 'creditAccount', 'amount'],
    before: [
      section('Journal details', [date, field('cb', 'C / B')]),
      section('Accounts and amount', [
        choice('debitAccount', 'Debit account', '/master/accounts'),
        choice('creditAccount', 'Credit account', '/master/accounts'),
        required('amount', 'Amount', { type: 'number', min: 0, step: '0.01' }),
        field('remark', 'Remark', { type: 'textarea', rows: 3 }),
      ]),
    ],
  },
  '/entry/production': {
    name: 'Production entry',
    columns: ['date', 'documentNumber', 'issueTo', 'item', 'kind', 'quantity'],
    before: [
      section('Document details', [date, documentNumber, field('issueTo', 'Issue to', { source: '/master/accounts', apiRequired: true })]),
      section('Production details', [
        item, quantity, number('pieces', 'Pcs', '1'),
        select('kind', 'Receipt / Issue', ['Receipt', 'Issue'], true), remark,
      ]),
    ],
  },
  ...transactions,
  ...sauda,
  ...ingot,
}

export function recordSchema(module, item) {
  return records[itemPath(module, item)]
}
