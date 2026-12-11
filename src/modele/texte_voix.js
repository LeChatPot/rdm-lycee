/* =====================================================================
   Texte prêt pour la lecture à voix haute. Commun à toutes les pages.
   Module sans DOM.
   ===================================================================== */
/** Texte prêt à être lu : unités et signes en toutes lettres. */
export function pourVoix(t) {
  return t.replace(/[  ]/g, ' ')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    .replace(/W\/\(m²·K\)/g, 'watts par mètre carré et par kelvin').replace(/W\/\(m·K\)/g, 'watts par mètre et par kelvin').replace(/m²·K\/W/g, 'mètres carrés kelvin par watt')
    .replace(/W\/m²/g, 'watts par mètre carré').replace(/W\/m(?![\p{L}])/gu, 'watts par mètre').replace(/g\/m²/g, 'grammes par mètre carré')
    .replace(/ψ/g, 'psi').replace(/λ/g, 'lambda').replace(/[Φφ]/g, 'phi')
    .replace(/kN·m\/rad/g, 'kilonewtons mètres par radian').replace(/kN·m/g, 'kilonewtons mètres').replace(/kN\/m/g, 'kilonewtons par mètre').replace(/kN/g, 'kilonewtons')
    .replace(/N·m/g, 'newtons mètres').replace(/N\/m/g, 'newtons par mètre').replace(/(\d) N(?![\p{L}])/gu, '$1 newtons')
    .replace(/MPa/g, 'mégapascals').replace(/m\/s²/g, 'mètres par seconde carrée').replace(/(\d) mm(?![\p{L}])/gu, '$1 millimètres').replace(/(\d) m(?![\p{L}])/gu, '$1 mètres').replace(/(\d) ?°/g, '$1 degrés')
    .replace(/L\/(\d+)/g, 'L sur $1').replace(/Mf/g, 'moment fléchissant').replace(/x = /g, 'x égale ').replace(/ = /g, ' égale ').replace(/−(?=\d)/g, 'moins ').replace(/σ/g, 'sigma').replace(/ +\| +/g, '. ');
}
