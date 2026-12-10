// Regole per i dati che cambiano con le stagioni.
//
// Ogni dato variabile è una lista ordinata di voci { from: <stagione>, ... }.
// Si mostra l'ultima voce con from <= stagione scelta (situazione all'inizio
// del primo episodio). Se nessuna è ancora valida si mostra la prima: è la regola
// "se non si sa ancora, mostra il primo nome che la serie rivela".

export function atSeason(entries, season) {
  if (!Array.isArray(entries) || entries.length === 0) return undefined;
  let current;
  for (const entry of entries) {
    if (entry.from <= season) current = entry;
  }
  return current ?? entries[0];
}

/** Note ed eventi già accaduti all'inizio della stagione scelta. */
export function notesUntil(notes, season) {
  return (notes ?? []).filter((n) => n.from <= season);
}

/** Id della casata di un luogo nella stagione scelta (null se nessuna). */
export function houseAt(place, season) {
  return atSeason(place.house, season)?.id ?? null;
}
