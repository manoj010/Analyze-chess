// Persistence adapter for completed openings:
// - Electron Desktop: progress.json in app userData via IPC
// - React Web (local or Vercel): browser localStorage
// - Future cloud sync: swap this single module to Supabase

const STORAGE_KEY = 'chess_completed_openings_v1';

export function getOpeningKey(opening) {
  return `${opening.name}::${opening.moves}`;
}

export async function loadCompletedOpenings() {
  if (typeof window !== 'undefined' && window.progressAPI) {
    try {
      const data = await window.progressAPI.load();
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function saveCompletedOpenings(completedMap) {
  if (typeof window !== 'undefined' && window.progressAPI) {
    try {
      await window.progressAPI.save(completedMap);
      return;
    } catch {
      // ignore write error
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(completedMap));
  } catch {
    // ignore quota errors
  }
}
