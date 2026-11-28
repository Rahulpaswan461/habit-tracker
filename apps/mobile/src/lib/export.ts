import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { listEntries, listHabits } from '../db/repo';

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  // Quote, and neutralise spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Build a CSV on-device and open the share sheet. Nothing is uploaded. */
export async function exportCsv() {
  const [habits, entries] = await Promise.all([listHabits(), listEntries()]);
  const byId = new Map(habits.map((h) => [h.id, h]));
  const rows = [['date', 'habit', 'category', 'kind', 'value', 'target', 'unit', 'source']];
  for (const e of [...entries].sort((a, b) => a.day.localeCompare(b.day))) {
    const h = byId.get(e.habitId);
    if (!h) continue;
    rows.push([e.day, h.name, h.category, h.kind, String(e.value), String(h.target), h.unit ?? '', e.source]);
  }
  const file = new File(Paths.cache, `zenith-export-${Date.now()}.csv`);
  file.write(rows.map((r) => r.map(cell).join(',')).join('\n'));
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export Zenith data' });
}
