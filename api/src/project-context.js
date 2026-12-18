/** Texte saisi par l’utilisateur, partagé avec la PWA. L’activité calculée reste hors de la base. */
export const MAX_PROJECT_CONTEXT = 12_000;

export function normalizeProjectContext(value) {
  if (value == null) return null;
  const text = typeof value === 'string' ? value.trim() : null;
  if (text === null || text.length > MAX_PROJECT_CONTEXT || text.includes('\0')) {
    throw Object.assign(new Error('Le résumé du contexte doit être un texte de 12 000 caractères maximum.'), { status: 400 });
  }
  return text || null;
}
