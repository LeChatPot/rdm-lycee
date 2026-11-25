/* =====================================================================
   Interface – lecture à voix haute avec le navigateur (speechSynthesis).
   Seules les voix françaises installées sur l'ordinateur servent : aucun
   texte n'est envoyé à un service en ligne.
   ===================================================================== */
export const SANS_VOIX = 'Aucune voix française n\'est installée sur cet ordinateur : la lecture à voix haute n\'est pas possible. Le texte est dans le panneau Description.';

function voixFrancaise() {
  return window.speechSynthesis ? speechSynthesis.getVoices().find(v => /^fr/i.test(v.lang) && v.localService) || null : null;
}
/** La liste des voix arrive parfois après le chargement de la page. */
function attendreVoix() {
  return new Promise(suite => {
    if (!window.speechSynthesis || voixFrancaise()) { suite(voixFrancaise()); return; }
    let fini = false;
    const finir = () => { if (!fini) { fini = true; suite(voixFrancaise()); } };
    speechSynthesis.addEventListener('voiceschanged', finir, { once: true });
    setTimeout(finir, 1000);
  });
}
export function lectureEnCours() { return !!window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending); }
export function arreterLecture() { if (window.speechSynthesis) speechSynthesis.cancel(); }
/** Lit les phrases l'une après l'autre ; dit clairement si aucune voix ne convient. */
export function lireVoixHaute(phrases, signaler, surEtat) {
  attendreVoix().then(v => parler(v, phrases, signaler, surEtat));
}
function parler(v, phrases, signaler, surEtat) {
  if (!v) { signaler(SANS_VOIX); return; }
  arreterLecture();
  phrases.map(D.pourVoix).forEach((t, i) => {
    const u = new SpeechSynthesisUtterance(t);
    u.voice = v; u.lang = v.lang; u.rate = 0.9;
    if (i === phrases.length - 1) u.onend = surEtat;
    u.onerror = surEtat;
    speechSynthesis.speak(u);
  });
  surEtat();
}
