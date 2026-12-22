import { Icon } from "../components/Icon";
import { EmergencyNumbers } from "../components/ui";
import { APP_NAME, LEGAL } from "../config";
import { navigate, type LegalSection } from "../lib/router";

const TABS: { key: LegalSection; label: string }[] = [
  { key: "confidentialite", label: "Confidentialité" },
  { key: "conditions", label: "Conditions" },
  { key: "mentions", label: "Mentions légales" },
];

export function LegalScreen({ section, back }: { section: LegalSection; back: string }) {
  return (
    <div className="screen legal">
      <div className="topbar">
        <button className="icon-btn spring" onClick={() => navigate(back)} aria-label="Retour"><Icon name="left" /></button>
        <h2>Informations légales</h2>
      </div>
      <div className="seg">
        {TABS.map((t) => (
          <button key={t.key} className={t.key === section ? "on" : ""} aria-pressed={t.key === section}
            onClick={() => navigate(`/legal/${t.key}`)}>{t.label}</button>
        ))}
      </div>
      <section className="card">
        {section === "mentions" ? <Mentions /> : section === "conditions" ? <Conditions /> : <Privacy />}
        <p className="muted small">Dernière mise à jour : {LEGAL.updated}.</p>
      </section>
    </div>
  );
}

function Contact() {
  return LEGAL.contactEmail
    ? <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
    : <strong className="warn">adresse de contact à compléter</strong>;
}

function Publisher() {
  return LEGAL.publisher ? <strong>{LEGAL.publisher}</strong> : <strong className="warn">nom de l'éditeur à compléter</strong>;
}

function Mentions() {
  return (
    <>
      <h3>Éditeur</h3>
      <p>{APP_NAME} est édité, à titre non professionnel, par <Publisher />. Contact : <Contact />.</p>
      <a className="github-card spring" href={`https://github.com/${LEGAL.github}`} target="_blank" rel="noreferrer">
        <Icon name="github" size={30} />
        <span>
          <strong>{LEGAL.github}</strong>
          <span className="muted small">Mon compte GitHub</span>
        </span>
        <Icon name="right" size={20} />
      </a>
      <h3>Hébergement</h3>
      <p>
        <strong>Site :</strong> GitHub Pages — GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.{" "}
        <a href="https://support.github.com" target="_blank" rel="noreferrer">support.github.com</a>
      </p>
      <p>
        <strong>Comptes et alertes :</strong> Supabase, base de données située à Paris (France).{" "}
        <a href="https://supabase.com/support" target="_blank" rel="noreferrer">supabase.com/support</a>
      </p>
      <h3>Crédits et licences</h3>
      <p>
        Code de {APP_NAME} : licence MIT. Cartes : ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">contributeurs OpenStreetMap</a>,
        données sous licence ODbL. Affichage des cartes : Leaflet (BSD-2-Clause). Police Gabarito : SIL Open Font License.
      </p>
      <p>Google Maps, Apple Plans et Waze sont des marques de leurs propriétaires. {APP_NAME} n'est pas lié à ces sociétés.</p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <p>Ta position n'est partagée que si <strong>tu lances une alerte</strong>. Pas de publicité, pas de revente, pas de mesure d'audience.</p>

      <h3>Qui est responsable</h3>
      <p><Publisher />, joignable à : <Contact />.</p>

      <h3>Ce qui est enregistré, et pourquoi</h3>
      <ul>
        <li><strong>Adresse e-mail et prénom</strong> : créer ton compte, te connecter, dire à tes proches qui appelle.</li>
        <li><strong>Âge</strong> : savoir s'il faut l'accord d'un parent. Il n'est pas montré aux membres de tes groupes.</li>
        <li><strong>Avant 15 ans, accord parental</strong> : l'e-mail du parent pour lui envoyer la demande, puis son compte, sa réponse, la date et la version du texte accepté, pour pouvoir prouver l'accord.</li>
        <li><strong>Groupes, rôles et demandes d'adhésion</strong> : savoir qui prévenir.</li>
        <li><strong>Alertes</strong> : date, groupe, état, et réponses des proches (« a vu », « arrive »).</li>
        <li><strong>Position GPS, précision et batterie</strong> : seulement pendant une alerte que tu as lancée. Seule la dernière position est gardée, pas ton trajet.</li>
        <li><strong>Notifications</strong> : l'identifiant technique de ton appareil et le type de navigateur.</li>
        <li><strong>Journaux techniques des hébergeurs</strong> (dont l'adresse IP) : sécurité et dépannage.</li>
      </ul>
      <p>
        Base légale : ces données sont nécessaires au service que tu demandes (RGPD, art. 6.1.b) ; les journaux servent à la
        sécurité (intérêt légitime, art. 6.1.f) ; l'âge et la preuve de l'accord parental servent à respecter la loi
        (art. 6.1.c et 8). La localisation et les notifications demandent en plus ton autorisation
        sur l'appareil, que tu peux retirer à tout moment dans ses réglages.
      </p>

      <h3>Enfants de moins de 15 ans</h3>
      <p>
        Il faut l'accord de l'enfant <strong>et</strong> d'un parent. Le parent répond depuis son propre compte, ou crée
        lui-même le compte de son enfant et lui donne un code. Sans réponse, l'enfant ne peut ni créer ni rejoindre un groupe.
      </p>
      <p>
        Le parent peut retirer son accord à tout moment dans Réglages, « Mes enfants » : le compte de l'enfant est supprimé.
        Il ne voit la position de son enfant que si celui-ci lance une alerte dans un groupe commun.
      </p>

      <h3>Combien de temps</h3>
      <ul>
        <li><strong>Position, précision, batterie :</strong> effacées automatiquement 7 jours après le début de l'alerte.</li>
        <li><strong>E-mail du parent dans la demande :</strong> effacé dès sa réponse, ou au bout de 30 jours sans réponse.</li>
        <li><strong>Compte d'enfant jamais autorisé et sans groupe :</strong> supprimé au bout de 30 jours environ.</li>
        <li><strong>Compte, groupes, historique des alertes :</strong> jusqu'à la suppression de ton compte ou du groupe.</li>
        <li>Des copies peuvent rester quelque temps dans les sauvegardes et journaux des hébergeurs.</li>
      </ul>

      <h3>Qui voit quoi</h3>
      <p>
        Les membres du groupe voient ton prénom et tes alertes dans ce groupe. Une personne arrivée après une alerte
        terminée ne la voit pas.
      </p>
      <p>Des services techniques interviennent aussi :</p>
      <ul>
        <li><strong>Supabase</strong> : comptes et base de données, à Paris.</li>
        <li><strong>Gmail (Google)</strong> : ton adresse e-mail, pour envoyer le code de connexion, et celle d'un parent, pour lui demander son accord.</li>
        <li><strong>GitHub</strong> : hébergement du site.</li>
        <li><strong>Google, Apple, Mozilla ou Microsoft</strong>, selon ton navigateur : acheminement des notifications, dont le contenu est chiffré.</li>
        <li><strong>OpenStreetMap</strong> : quand une carte s'affiche, il reçoit l'adresse IP et la zone regardée, donc le secteur approximatif de l'alerte.</li>
        <li><strong>Google Maps, Apple Plans ou Waze</strong> : la position de l'alerte, seulement si un proche touche leur bouton.</li>
      </ul>

      <h3>Hors de l'Union européenne</h3>
      <p>
        La base est en France, mais Supabase, Gmail, GitHub et les services de notification ou d'itinéraire peuvent traiter des
        données hors de l'UE, notamment aux États-Unis. Pour Supabase, ces transferts s'appuient sur les clauses
        contractuelles types de la Commission européenne.
      </p>

      <h3>Sur ton appareil</h3>
      <p>
        {APP_NAME} garde ta session, tes préférences et ta dernière position, uniquement pour fonctionner. Aucun traceur
        publicitaire. La dernière position est effacée quand tu te déconnectes.
      </p>

      <h3>Tes droits</h3>
      <p>
        Tu peux modifier ton prénom et <strong>supprimer ton compte</strong> dans les Réglages. Pour obtenir une copie de tes
        données, les corriger, t'opposer ou limiter leur usage, écris à <Contact />. Réponse sous un mois. Tu peux aussi
        saisir la <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noreferrer">CNIL</a>.
      </p>
    </>
  );
}

function Conditions() {
  return (
    <>
      <h3>{APP_NAME} ne remplace pas les secours</h3>
      <p>En cas de danger, appelle d'abord les secours. {APP_NAME} prévient seulement tes proches :</p>
      <EmergencyNumbers />

      <h3>Une alerte peut ne pas arriver</h3>
      <p>
        L'envoi dépend du réseau, de la batterie, du GPS, du téléphone de chacun et de services extérieurs. Un téléphone en
        silencieux ou éteint peut ne pas sonner. La position peut être imprécise ou absente. Ne compte jamais
        uniquement sur {APP_NAME}.
      </p>

      <h3>Si tu reçois une alerte</h3>
      <p>
        Appelle les secours et <strong>ne te mets pas en danger</strong>. Personne ne te demande d'intervenir si c'est risqué
        pour toi ou pour d'autres.
      </p>

      <h3>Ce que tu acceptes</h3>
      <ul>
        <li>Lancer une alerte seulement en cas de besoin réel, et annuler vite une fausse alerte.</li>
        <li>N'inviter que des personnes de confiance, et avec leur accord.</li>
        <li>Ne pas utiliser {APP_NAME} pour surveiller, harceler ou piéger quelqu'un.</li>
        <li>Ne pas diffuser la position d'un proche en dehors de l'aide à lui apporter.</li>
      </ul>

      <h3>Âge</h3>
      <p>
        Donne ton vrai âge. Avant 15 ans, il faut l'accord d'un parent ou responsable légal. Seule une personne qui a
        vraiment cette responsabilité peut donner cet accord.
      </p>

      <h3>Où le service est proposé</h3>
      <p>
        {APP_NAME} est pensé pour la France et l'Union européenne. Il n'est pas destiné aux personnes résidant aux États-Unis.
        Hors de ton pays, vérifie les numéros d'urgence locaux.
      </p>

      <h3>Responsabilité et droit applicable</h3>
      <p>
        {APP_NAME} est gratuit et fourni sans garantie de disponibilité. Rien ici ne limite les droits que la loi te donne ni une
        responsabilité qui ne peut pas être exclue, notamment en cas de dommage corporel. Le droit français s'applique,
        sans te priver des protections de ton pays de résidence.
      </p>

      <h3>Arrêter</h3>
      <p>Tu peux supprimer ton compte à tout moment dans les Réglages.</p>
    </>
  );
}
