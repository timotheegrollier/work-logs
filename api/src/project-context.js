/** Texte saisi par l’utilisateur, partagé avec la PWA. Aucune limite de taille :
 * un long fichier de consignes (AGENTS.md, CLAUDE.md) doit pouvoir être importé en entier. */
export function normalizeProjectContext(value) {
  if (value == null) return null;
  const text = typeof value === 'string' ? value.trim() : null;
  if (text === null || text.includes('\0')) {
    throw Object.assign(new Error('Le résumé du contexte doit être un texte.'), { status: 400 });
  }
  return text || null;
}
