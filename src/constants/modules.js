import { Archive, ClipboardPenLine, Database, Files, Wrench } from 'lucide-react'

const shortcuts = '1234567890ABC'

export const modules = [
  { id: 'master', name: 'Master', icon: Database, items: [
    'Accounts', 'Groups', 'Item',
  ] },
  { id: 'entry', name: 'Entry', icon: ClipboardPenLine, items: [
    'Cash Entry', 'Sales', 'Purchase', 'Sauda Prch', 'Sauda Sale', 'J V Entry',
    'Job Rec.', 'Job Issue', 'Production', 'Ingot Recd', 'Ingot Desp',
  ] },
  { id: 'reports', name: 'Reports', icon: Files, items: [
    'Cash Book', 'A/c Statement', 'Sales Book', 'Purchase Book', 'Pending Sauda',
    'J V Book', 'Days Book', 'Short Ledger1', 'Short Ledger2', 'Int. on %',
    'Suda Statment', 'Short Ledger3', 'Job Register',
  ] },
  { id: 'utility', name: 'Utility', icon: Wrench, items: [
    'Trial Balance', 'Job Book', 'Slip Print', 'Profit & Loss', 'Balance Sheet',
    'Item Ledger', 'Item Summary', 'Job Ledger', 'Party summary', 'Suda Register',
    'Transp.Ledger', 'Gadi Report',
  ] },
  { id: 'tools', name: 'Tools', icon: Archive, items: [
    'Indexing', 'New Year', 'Remove Data', 'Backup', 'Restore',
  ] },
].map((module) => ({
  ...module,
  items: module.items.map((name, index) => ({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''),
    name,
    shortcut: shortcuts[index],
  })),
}))

export function itemPath(module, item) {
  return '/' + module.id + '/' + item.id
}
