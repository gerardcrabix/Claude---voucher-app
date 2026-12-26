import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { listerEnseignes, modifierBon, obtenirBon, obtenirPdf } from '../db/repository.js';
import { eurosVersCentimes, centimesVersAffichage } from '../utils/money.js';
import { useIdentity } from '../identity/IdentityContext.jsx';
import { extraireImageCodeBarres } from '../pdf/lecteurPdfMinimal.js';
import { bitmapPourCaisse, estImageQr, exigeCodeBarres } from '../utils/codeCaisse.js';
import { bitmapMonochromeVersDataUrl } from '../utils/image.js';
import { ajouterEntree } from '../diagnostic/journal.js';
import ChampsBon from '../components/ChampsBon.jsx';
import SelecteurVisibilite from '../components/SelecteurVisibilite.jsx';

// Édition complète d'un bon existant : toutes les infos saisies à la
// création (enseigne comprise) restent modifiables ensuite. Les mouvements
// et corrections de solde ne sont pas touchés par cet écran — c'est
// volontaire, ils ont leur propre historique.
export default function EditerBon() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { identite } = useIdentity();

  const [enseignes, setEnseignes] = useState([]);
  const [charge, setCharge] = useState(false);
  const [enseigneNom, setEnseigneNom] = useState('');
  const [montant, setMontant] = useState('');
  const [dateAchat, setDateAchat] = useState('');
  const [dateExpiration, setDateExpiration] = useState('');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [visibilite, setVisibilite] = useState('partage');
  // Pour savoir, à l'enregistrement, si le code-barres/QR existant (celui
  // chargé avec le bon — peut être un vrai code-barres extrait d'un PDF)
  // doit être conservé tel quel ou régénéré : seulement si le code du bon
  // n'a pas changé, faute de quoi l'image ne correspondrait plus.
  const [codeOriginal, setCodeOriginal] = useState('');
  const [pinOriginal, setPinOriginal] = useState('');
  const [codeBarresUrlOriginal, setCodeBarresUrlOriginal] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    listerEnseignes().then(setEnseignes);
    obtenirBon(id, identite).then((bon) => {
      if (!bon) return;
      setEnseigneNom(bon.enseigne?.nom ?? '');
      setMontant((bon.montantInitial / 100).toString().replace('.', ','));
      setDateAchat(bon.dateAchat);
      setDateExpiration(bon.dateExpiration ?? '');
      setCode(bon.code ?? '');
      setPin(bon.pin ?? '');
      setVisibilite(bon.visibilite || 'partage');
      setCodeOriginal(bon.code ?? '');
      setPinOriginal(bon.pin ?? '');
      setCodeBarresUrlOriginal(bon.codeBarresUrl ?? null);
      setCharge(true);
    });
  }, [id, identite]);

  async function valider(e) {
    e.preventDefault();
    setErreur(null);

    if (enseigneNom.trim() === '') {
      setErreur('Indiquez une enseigne.');
      return;
    }
    const montantCentimes = eurosVersCentimes(montant);
    if (montantCentimes == null || montantCentimes <= 0) {
      setErreur('Entrez un montant valide, supérieur à 0.');
      return;
    }
    if (code.trim() === '') {
      setErreur('Le code du bon est obligatoire.');
      return;
    }

    // Le code-barres/QR ne vaut que pour le code exact qu'il encode : s'il
    // n'a pas changé, on garde l'image existante (potentiellement un vrai
    // code-barres extrait d'un PDF, pas juste un QR générique) ; sinon elle
    // est régénérée depuis le nouveau code.
    // Exception : un QR enregistré (ou une image absente) est réexaminé. Si le
    // PDF joint au bon contient un vrai code, c'est lui qui est repris, quelle
    // que soit l'enseigne. Sinon le QR reste, sauf pour une enseigne connue
    // pour exiger un code-barres (voir utils/codeCaisse.js) : un code-barres est alors généré.
    // Il suffit donc d'ouvrir "Modifier" et d'enregistrer pour réparer un bon.
    setEnCours(true);
    let codeBarresUrl = codeBarresUrlOriginal;
    // Le PIN compte aussi pour ces enseignes : leur code-barres peut le contenir.
    const codeModifie = code.trim() !== codeOriginal.trim()
      || (exigeCodeBarres(enseigneNom) && pin.trim() !== pinOriginal.trim());
    const aReexaminer = !codeBarresUrlOriginal || estImageQr(codeBarresUrlOriginal);
    if (codeModifie || aReexaminer) {
      let bitmap = null;
      if (!codeModifie) {
        try {
          const pdf = await obtenirPdf(id);
          if (pdf?.blob) bitmap = extraireImageCodeBarres(await pdf.blob.arrayBuffer());
        } catch (err) {
          ajouterEntree('editer-bon', `Échec relecture du PDF : ${err?.message}`, err?.stack);
        }
      }
      try {
        if (codeModifie || bitmap || !codeBarresUrlOriginal || exigeCodeBarres(enseigneNom)) {
          codeBarresUrl = null;
          const image = bitmapPourCaisse({ enseigneNom, code, pin, bitmap });
          if (image) codeBarresUrl = bitmapMonochromeVersDataUrl(image);
        }
      } catch (err) {
        ajouterEntree('editer-bon', `Échec génération code-barres/QR : ${err?.message}`, err?.stack);
      }
    }

    try {
      await modifierBon({
        id,
        enseigneNom: enseigneNom.trim(),
        montantInitial: montantCentimes,
        dateAchat,
        dateExpiration: dateExpiration || null,
        code,
        pin,
        visibilite,
        codeBarresUrl,
        auteur: identite,
      });
      navigate(`/bon/${id}`);
    } catch {
      setErreur('Une erreur est survenue, réessayez.');
      setEnCours(false);
    }
  }

  if (!charge) {
    return <div className="contenu"><p className="texte-discret">Chargement…</p></div>;
  }

  return (
    <div className="contenu">
      <Link to={`/bon/${id}`} className="bouton-discret">← Retour</Link>
      <h1>Modifier le bon</h1>
      <p className="texte-discret">
        Le montant initial est {centimesVersAffichage(eurosVersCentimes(montant) ?? 0)} — le
        modifier ici ne touche pas aux dépenses déjà enregistrées, seulement à l'information de
        départ.
      </p>
      <form onSubmit={valider}>
        <ChampsBon
          enseignes={enseignes}
          enseigneNom={enseigneNom}
          setEnseigneNom={setEnseigneNom}
          montant={montant}
          setMontant={setMontant}
          dateAchat={dateAchat}
          setDateAchat={setDateAchat}
          dateExpiration={dateExpiration}
          setDateExpiration={setDateExpiration}
          code={code}
          setCode={setCode}
          pin={pin}
          setPin={setPin}
        />

        <SelecteurVisibilite valeur={visibilite} onChange={setVisibilite} />

        {erreur && <p className="champ erreur">{erreur}</p>}

        <button
          type="submit"
          className="bouton-grand bouton-principal bouton-pleine-largeur"
          disabled={enCours}
        >
          Enregistrer les modifications
        </button>
      </form>
    </div>
  );
}
