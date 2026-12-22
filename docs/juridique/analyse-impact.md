# Analyse d'impact (AIPD) et registre — brouillon

> Brouillon du 22 décembre 2026, à relire, compléter et valider par le responsable (idéalement avec un juriste).
> Textes visés : RGPD art. 30 (registre) et art. 35 (analyse d'impact).

## 1. Pourquoi une analyse d'impact

La CNIL la demande quand au moins deux critères de risque sont réunis. Ici : **données de localisation** et
**personnes vulnérables** (enfants, personnes âgées).

## 2. Le traitement (registre)

| Élément | Contenu |
|---|---|
| Responsable | Naïl Bekdas, djan.contact@gmail.com |
| But | Prévenir un groupe de proches qu'une personne demande de l'aide, et leur montrer où elle est |
| Personnes | Utilisateurs de l'application, enfants compris |
| Données | E-mail, prénom, âge déclaré, accord parental (e-mail du parent jusqu'à sa réponse, compte du parent, réponse, date, version du texte), groupes et rôles, demandes d'adhésion, alertes, réponses, position GPS, précision, batterie, abonnement aux notifications, type de navigateur |
| Base légale | Exécution du service demandé (art. 6.1.b) ; sécurité (art. 6.1.f) ; âge et accord parental : obligation légale (art. 6.1.c et 8, loi Informatique et Libertés art. 45) |
| Destinataires | Membres du groupe alerté |
| Sous-traitants et services | Supabase (base à Paris), GitHub (site), Gmail (envoi des e-mails), services de notification des navigateurs, OpenStreetMap ; Google, Apple ou Waze si un proche ouvre un itinéraire |
| Hors UE | Possible (États-Unis, Singapour) : clauses contractuelles types pour Supabase |
| Durées | Position, précision, batterie : 7 jours. E-mail du parent : jusqu'à sa réponse, 30 jours au plus. Compte d'enfant jamais autorisé et sans groupe : 30 jours. Le reste : jusqu'à la suppression du compte ou du groupe |

## 3. Nécessité et proportion

- La position n'est lue et envoyée que pendant une alerte lancée par la personne elle-même.
- Seule la dernière position est conservée, jamais le trajet.
- Personne ne peut déclencher la localisation d'un autre membre.

## 4. Risques et mesures

| Risque | Gravité | Mesures en place | Reste à faire |
|---|---|---|---|
| Un intrus voit la position | Élevée | Règles d'accès par ligne (RLS), code d'invitation et validation par un admin | Vérifier régulièrement la liste des membres |
| Un nouveau membre consulte d'anciennes alertes | Moyenne | Bloqué côté base (`0002_rgpd.sql`) | — |
| Conservation trop longue | Moyenne | Effacement automatique toutes les heures au-delà de 7 jours | Définir une durée pour les comptes inactifs |
| Alerte non reçue | Élevée | Avertissements sur l'accueil, l'écran de connexion et les conditions | Tester sur plusieurs téléphones |
| Un proche se met en danger | Élevée | Message de prudence dans la notification et sur l'écran d'alerte | — |
| Pression pour utiliser l'appli (couple, famille) | Élevée | Pas de suivi permanent, départ du groupe et suppression du compte libres | — |
| Enfant inscrit sans accord parental | Élevée | Âge demandé à l'inscription ; avant 15 ans, accord d'un parent depuis son propre compte (adresse vérifiée), blocage côté base (`0003_accord_parental.sql`), retrait possible à tout moment | Mettre en ligne et tester avec un vrai e-mail |
| Enfant qui ment sur son âge ou donne l'e-mail d'un ami | Moyenne | Question neutre, âge non modifiable, le parent doit avoir déclaré 18 ans ou plus et confirmer sa responsabilité légale | Risque restant accepté : pas de pièce d'identité demandée, pour ne pas collecter plus de données |
| Parent qui surveille son enfant | Moyenne | Aucune position visible hors d'une alerte lancée par l'enfant | — |
| Compte créé avant la règle, âge inconnu | Moyenne | Âge demandé sur l'accueil ; l'alerte reste utilisable en attendant | Fixer une date limite de réponse |
| Boîte mail piratée | Moyenne | Code à usage unique, valable 1 h | — |

## 5. À faire par le responsable

- [x] Remplir `LEGAL` dans `src/config.ts` (nom et e-mail de contact).
- [x] Accord de sous-traitance (DPA) de Supabase : inclus d'office dans ses conditions d'utilisation, sans signature
  (vérifié le 22 décembre 2026, version 2.1 du 7 décembre 2026 : <https://supabase.com/legal/customer-resources/data-processing-addendum>).
  En garder une copie.
- [x] Citer le service d'envoi d'e-mails (Gmail).
- [ ] Avant une ouverture au grand public : passer à un service d'e-mail avec contrat de sous-traitance (DPA), par exemple Brevo.
- [ ] Nom « Djan » : première recherche faite le 22 décembre 2026 sur TMview (marques françaises, européennes et
  internationales). Aucune marque « DJAN » seule en classes 9, 42 ou 45, mais « DJAN » est déposée en France en classes
  14, 18, 24 et 25 (n° 4887353), et des noms proches sont enregistrés en classes 9 et 42 : « DJON » (France, n° 5280495),
  « Jan » (international, n° 1828197, pays couverts à vérifier), « django » (La Banque Postale, n° 4930682) et
  « Djanis » (France, n° 5052946). Risque réel de conflit. À faire valider par un conseil en propriété industrielle avant de déposer ou de publier.
- [ ] En cas de fuite de données : prévenir la CNIL sous 72 h si elle présente un risque (art. 33).
- [ ] Refaire cette analyse avant tout canal « Monde » (position partagée avec des inconnus).

- [ ] Faire confirmer par un juriste que l'accord d'un seul parent suffit.

**Conclusion provisoire :** risque acceptable pour un cercle familial restreint. **Ne pas ouvrir au public** tant que
l'accord parental n'est pas en ligne et testé avec un vrai parent.
