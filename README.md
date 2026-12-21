# 🔔 Tocsin

**Un appui, tes proches accourent.**

Tocsin est une application d'alerte familiale open source. Un membre du groupe appuie sur le bouton d'alerte :
tous les téléphones et PC du groupe sonnent, affichent « Secourez [Prénom] », sa position GPS en direct,
l'itinéraire (Google Maps, Apple Plans, Waze) et les numéros d'urgence (17, 18, 15, 112).

> ⚠️ Tocsin est une aide entre proches. Il ne remplace pas les secours : en cas de danger immédiat, appelle le 17 ou le 112.

## Fonctionnalités (V1 — Famille)

- Connexion par **code reçu par e-mail** (code aléatoire à usage unique, valable 1 h, pas de mot de passe),
  un compte par personne, enfants compris.
- **Groupes illimités** (« Famille », « Potes de Saint-Gilles »…) avec rôles : créateur, administrateurs, membres.
  Un admin peut nommer d'autres admins.
- **Invitation par code** → demande envoyée aux admins → validation dans l'appli.
- **4 gestes de déclenchement** au choix (Réglages) : appui long, appui simple, double appui (2 s), glisser vers la droite.
- **Alerte immédiate** + compte à rebours de 10 s **pour annuler uniquement** (« fausse alerte » envoyée aux proches).
- **Suivi GPS en direct** pendant l'alerte (écran maintenu allumé, économie de batterie, signal perdu signalé).
- Bouton **« J'y vais »** : l'émetteur et le groupe sont prévenus.
- **Sirène** dans l'appli ouverte, notifications push sur téléphone, notifications Windows sur PC.
- Positions GPS **effacées après 7 jours**.
- Canal **Monde** (alertes de proximité) : prévu pour la V2, déjà pris en compte dans la base de données.

## Installer

| Appareil | Comment |
|---|---|
| **iPhone** | Ouvrir le site dans Safari → Partager → « Sur l'écran d'accueil ». Les notifications ne marchent qu'une fois installé (iOS 16.4+). |
| **Android** | Ouvrir le site dans Chrome → ⋮ → « Installer l'application ». |
| **PC Windows** | Télécharger `Tocsin-Setup-x.y.z.exe` dans les [Releases](../../releases) et l'installer. L'appli démarre avec Windows et reste près de l'horloge. |

### Limites connues (application web)

Une application web ne peut pas faire sonner un téléphone en mode silencieux ou « Ne pas déranger », et sur iPhone
le suivi GPS s'arrête quand l'écran se verrouille. Une version native (iOS/Android) pourra lever ces limites
(alertes critiques Apple, canal d'alarme Android).

## Développement

```bash
npm install
npm run dev            # site en local sur http://localhost:5173
npm run build          # site de production dans dist/
npm run desktop        # lance l'appli PC
npm run desktop:build  # crée l'installateur Windows dans release/
npm run icons          # régénère les icônes
```

### Architecture

- **Front** : React + TypeScript + Vite, police Outfit, PWA (manifest + service worker), carte Leaflet/OpenStreetMap.
- **PC** : Electron (`electron/`), même code que le site, chargé localement.
- **Back** : Supabase
  - Postgres avec sécurité au niveau des lignes (RLS) : chacun ne voit que ses groupes et leurs alertes.
  - Toutes les écritures sensibles passent par des fonctions SQL (`trigger_alert`, `request_join`, `decide_join`…).
  - Temps réel Supabase pour les alertes et les réponses.
  - Fonction Edge `send-push` (Web Push / VAPID), appelée **par la base de données** (pg_net) à chaque événement :
    les notifications partent même si le téléphone de l'émetteur perd le réseau juste après l'appui.

### Héberger ta propre instance

1. Crée un projet Supabase, applique `supabase/migrations/0001_init.sql`.
2. Déploie `supabase/functions/send-push` sans vérification JWT (la fonction s'authentifie elle-même).
3. Génère une paire de clés VAPID et remplis la table `private.app_config` :
   `functions_url`, `internal_secret` (aléatoire), `vapid_public`, `vapid_private`, `vapid_subject`.
4. Dans Supabase → Authentication :
   - **Emails → Templates** : dans « Confirm signup » et « Magic link », remplace le contenu par `{{ .Token }}` (le code seul).
   - **Emails → SMTP Settings** : branche un vrai service d'envoi (Gmail, Brevo…). Sans lui, Supabase n'envoie
     les e-mails qu'aux membres de l'équipe du projet.
5. Copie `.env.example` en `.env.local` et renseigne l'URL, la clé publishable et la clé publique VAPID.

## Licence

MIT — voir [LICENSE](LICENSE).
