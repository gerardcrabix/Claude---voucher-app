// App installée sur l'écran d'accueil d'un iPhone : la page couvre tout
// l'écran, barre d'état comprise, mais iOS annonce (100dvh, innerHeight) une
// hauteur amputée de celle de cette barre. Il restait donc une bande vide sous
// la barre de navigation. Dans ce cas précis seulement, on impose la vraie
// hauteur de l'écran ; partout ailleurs, le CSS garde 100dvh.
export function hauteurAImposer({ installee, margeHaut, largeur, largeurEcran, hauteurEcran }) {
  const pleinEcranPortrait = largeur === largeurEcran && hauteurEcran > largeurEcran;
  return installee && margeHaut > 0 && pleinEcranPortrait ? hauteurEcran : null;
}

function margeHaut() {
  const sonde = document.createElement('div');
  sonde.style.cssText = 'position:absolute;visibility:hidden;padding-top:env(safe-area-inset-top)';
  document.body.appendChild(sonde);
  const valeur = parseFloat(getComputedStyle(sonde).paddingTop) || 0;
  sonde.remove();
  return valeur;
}

export function suivreHauteurEcran() {
  function ajuster() {
    const hauteur = hauteurAImposer({
      installee: window.navigator.standalone === true, // propre à iOS
      margeHaut: margeHaut(),
      largeur: window.innerWidth,
      largeurEcran: window.screen.width,
      hauteurEcran: window.screen.height,
    });
    const style = document.documentElement.style;
    if (hauteur) style.setProperty('--hauteur-app', `${hauteur}px`);
    else style.removeProperty('--hauteur-app');
  }
  ajuster();
  window.addEventListener('resize', ajuster);
  window.addEventListener('pageshow', ajuster);
}
