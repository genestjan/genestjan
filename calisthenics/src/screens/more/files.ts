/** Getting data off the phone: the backup file and the spreadsheet. */
import { NODES } from '../../content.ts'
import { ask, dayOf, setSettings, state } from '../../state.ts'
import { readAll } from '../../storage/db.ts'

function download(file: File) {
  const a = document.createElement('a'), url = URL.createObjectURL(file)
  a.href = url; a.download = file.name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
/** Everything except a workout in progress, stamped with this moment as the last backup. */
async function backup() {
  const stamp = Date.now(), data = await readAll()
  const text = JSON.stringify({ app: 'calisthenics', schemaVersion: 1, exportedAt: stamp, data: { ...data, settings: [{ ...state.settings, lastBackupAt: stamp }] } })
  return { stamp, file: new File([text], `calisthenics-backup-${dayOf(stamp)}.json`, { type: 'application/json' }) }
}
export async function saveBackup(): Promise<void> {
  const { stamp, file } = await backup()
  download(file); await setSettings({ lastBackupAt: stamp })
}
export const canShare = () => !!navigator.canShare?.({ files: [new File(['{}'], 'backup.json', { type: 'application/json' })] })
/** Only a share that went through counts as a backup. */
export async function shareBackup(): Promise<'shared' | 'cancelled' | 'refused'> {
  const { stamp, file } = await backup()
  try { await navigator.share({ files: [file], title: 'Blood Calisthenics backup' }) } catch (e) { return e instanceof Error && e.name === 'AbortError' ? 'cancelled' : 'refused' }
  await setSettings({ lastBackupAt: stamp }); return 'shared'
}
/** The mark in front tells a spreadsheet the file is UTF-8. */
export const saveCsv = () => download(new File(['\uFEFF', ask('export.csv', { nodes: NODES, logs: state.sets }).csv], `calisthenics-sets-${dayOf()}.csv`, { type: 'text/csv' }))
