# IMPLEMENTATION_PLAN.md
# WASSEL PRO — Plan d'implémentation (8 semaines)

## Phase 1-2 (Semaine 1) — Monorepo, infra, base de données
- Initialiser monorepo Turborepo (apps/web, apps/api, packages/database, packages/shared).
- Docker Compose : PostgreSQL, Redis, MinIO.
- Prisma schéma (~20 modèles), migrations versionnées.
- Seed : rôles, permissions, gouvernorats, délégations, super admin, société démo.
- Vérification : `prisma migrate`, seed, `prisma studio` smoke.

## Phase 2 (Semaine 2) — Authentification, sociétés, tenant, rôles, audit
- NestJS auth : login/logout, mot de passe oublié, réinitialisation, changement mdp (Argon2id, cookies HTTP-only).
- Rate limiting login.
- Sociétés : création auto (paramètres, séquence numérotation, admin).
- Résolution tenant `/c/[slug]`.
- Rôles/permissions fines (shipments.create, finance.manage, ...).
- AuditLog (connexion, changement statut, suppression, remise caisse, règlement).
- Tests d'isolation inter-sociétés.

## Phase 3 (Semaine 3) — Design system, layouts, branding, landing
- shadcn/ui + Tailwind, design system, typographie, couleurs (Navy, Turquoise, Gris, Orange).
- Layouts admin / boutique / livreur.
- Branding dynamique (variables CSS, logo société).
- Page d'accueil publique avec champ de suivi, services, FAQ, contact, CGU, confidentialité.

## Phase 4 (Semaine 4) — Colis, workflow, étiquettes PDF, tracking public
- Colis : création (tracking number auto, séquence + suffixe aléatoire), liste, filtres serveur + pagination, modification selon statut, annulation, affectation/réaffectation livreur.
- Workflow statuts avec table de règles + validation backend.
- ShipmentEvent immuable à chaque changement.
- Étiquettes PDF (logo, tracking, QR, destinataire, téléphone, adresse, COD).
- Tracking public (sans auth, rate limit IP, aucune donnée sensible).
- Actions groupées (affectation, impression).

## Phase 5 (Semaine 5) — Espace boutique, import CSV, espace livreur PWA
- Boutique : créer colis, import CSV avec aperçu + rapport lignes rejetées, suivi ses colis, COD (disponible/en attente/réglé), télécharger relevés.
- Livreur PWA (mobile-first, installable) : liste colis du jour, fiche destinataire (appel, itinéraire cartes), scan QR, confirmation récupération, confirmation livraison + encaissement COD, échec + motif, photo preuve, récapitulatif caisse.
- Idempotence (clé d'idempotence) sur changement statut/montant.

## Phase 6 (Semaine 6) — COD, caisse livreur, règlements boutiques
- Service règles COD centralisé (millimes, feePayer SENDER/RECIPIENT).
- CODTransaction par livraison. Caisse livreur (encaissé, remis, restant).
- CashCollection (sélection transactions, montant attendu/reçu, écart, validation, immuable après validation).
- ClientSettlement (net dû, paiement total/partiel, mode, référence, date), relevé PDF avec logo.
- FinancialLedgerEntry + contre-écritures.

## Phase 7 (Semaine 7) — Dashboard, soft delete + corbeille, IA
- Dashboard admin (données réelles, filtres période, graphiques volume/taux/performance).
- Soft delete + corbeille (consulter, rechercher, restaurer, suppression définitive super admin avec ERASE).
- Fonction IA 1 : lecture adresse tunisienne (LLM + Zod + liste officielle, suggestion non auto-enregistrée).
- Fonction IA 2 : score de risque échec (règles explicables, pas de simulation, "données insuffisantes" si pas assez).

## Phase 8 (Semaine 8) — Tests, sécurité, performance, docs, déploiement
- Tests Jest + Supertest (unitaires/intégration API).
- Playwright parcours critiques (boutique crée colis → livreur livre → finance valide caisse).
- Tests d'isolation inter-sociétés (14 cas obligatoires).
- Lint, typecheck, build de production.
- Documentation : installation, base de données, API (Swagger), déploiement.
- .env.example, README, comptes de démonstration.

## Critères d'acceptation
Deux sociétés simultanées avec isolation, tests d'isolation passés ; branding par société ; boutique crée/suit colis ; livreur livre + encaisse COD ; COD tracé livraison → règlement sans écart ; écritures validées corrigées par contre-écriture ; restauration corbeille ; 2 fonctions IA réelles ; install/lance via doc.
