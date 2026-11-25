/* =====================================================================
   Interface – envoi d'une section et de ses efforts vers la page Sections
   (commun à Flexion et Ossatures) : déposés dans le navigateur, puis la
   page Sections, rangée à côté de celle-ci, est ouverte.
   ===================================================================== */
/** Nom de la page Sections à partir du nom de la page ouverte ; '' si inconnu. */
function pageSections(chemin) {
  const nom = decodeURIComponent(chemin.split('/').pop());
  if (/^(index|ossatures)\.html$/.test(nom) || nom === '') return 'sections.html';
  return /^RDM_Lycee_(Flexion|Ossatures)\.html$/.test(nom) ? 'RDM_Lycee_Sections.html' : '';
}
/** o : { section, efforts { N, Ty, Mz } en N et N·m, origine }. */
export function envoyerVersSections(o, signaler) {
  try { window.localStorage.setItem('rdm-lycee-efforts', JSON.stringify(o)); } catch (err) { signaler('Ce navigateur ne garde rien : la section ne peut pas être envoyée.', 'erreur'); return; }
  const page = pageSections(window.location.pathname), f = page ? window.open(page, '_blank') : null;
  signaler(f ? 'La page Sections s\'ouvre avec ces efforts.' : 'C\'est prêt : ouvre la page Sections, la section et ses efforts y seront.', 'info');
}
