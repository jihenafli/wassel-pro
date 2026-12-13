# REQUIREMENTS_CHECKLIST.md
# WASSEL PRO — Checklist des exigences

## Multi-tenant & isolation
- [ ] companyId sur toute table métier
- [ ] companyId de session, jamais frontend
- [ ] Filtrage central (middleware/Prisma)
- [ ] Vérification relations inter-entités
- [ ] RLS PostgreSQL
- [ ] Permissions backend chaque endpoint
- [ ] Tests d'isolation inter-sociétés (lecture/modif/suppr/références croisées)

## Branding
- [ ] Logo, nom, 2 couleurs par société
- [ ] Variables CSS --brand-primary / --brand-secondary
- [ ] Résolution tenant /c/[slug] côté serveur
- [ ] Palette défaut (Navy, Turquoise, Gris, Orange)

## Authentification
- [ ] Connexion / déconnexion
- [ ] Mot de passe oublié / réinitialisation
- [ ] Modification mot de passe
- [ ] Cookies HTTP-only, Secure prod, SameSite
- [ ] Argon2id
- [ ] Limitation tentatives connexion

## Rôles & permissions
- [ ] PLATFORM_SUPER_ADMIN, COMPANY_ADMIN, DISPATCHER, FINANCE, DRIVER, CLIENT
- [ ] Permissions fines (shipments.create, finance.manage, ...)
- [ ] AuditLog actions sensibles

## Colis
- [ ] Création (tracking number auto unique/non prévisible)
- [ ] Tous champs (destinataire, téléphones, gouvernorat, délégation, adresse, description, poids, valeur, COD, frais, qui paie, instructions, date prévue)
- [ ] Consulter / modifier selon statut / annuler
- [ ] Affecter / réaffecter livreur
- [ ] Recherche/filtres serveur + pagination
- [ ] Import CSV (aperçu + rapport rejetés)
- [ ] Export CSV
- [ ] Étiquettes PDF (logo, tracking, QR, destinataire, téléphone, adresse, COD)
- [ ] Actions groupées (affectation, impression)

## Workflow statuts
- [ ] CREATED → PICKED_UP → AT_WAREHOUSE → OUT_FOR_DELIVERY → DELIVERED
- [ ] DELIVERY_FAILED, RETURNED, CANCELLED
- [ ] Table de règles transitions, validation backend
- [ ] ShipmentEvent immuable (colis, ancien/nouveau statut, date, utilisateur, livreur, motif, commentaire)
- [ ] Motifs échec (client absent, téléphone injoignable, refus, adresse incorrecte, reporté, autre)

## Tracking public
- [ ] Page sans auth, saisie tracking
- [ ] Statut actuel + historique chronologique + dates principales
- [ ] Pas de montants, livreur, boutique, autres colis
- [ ] Limite recherches par IP

## Espace boutique (client)
- [ ] Créer colis, import CSV
- [ ] Suivre ses colis + historique
- [ ] COD (disponible, en attente, réglé)
- [ ] Télécharger relevés
- [ ] Pas de données d'autres clients

## Espace livreur (PWA)
- [ ] Liste colis du jour
- [ ] Fiche destinataire (appel direct, itinéraire cartes)
- [ ] Scan QR
- [ ] Confirmation récupération
- [ ] Confirmation livraison + encaissement COD
- [ ] Échec + motif + photo preuve
- [ ] Récapitulatif caisse
- [ ] Idempotence (pas de doublons)

## Finance / COD
- [ ] Montants millimes (entiers)
- [ ] Règles COD centralisées (feePayer SENDER/RECIPIENT)
- [ ] CODTransaction par livraison
- [ ] Caisse livreur (encaissé, remis, restant)
- [ ] CashCollection (sélection, attendu, reçu, écart, validation, immuable validée)
- [ ] ClientSettlement (net dû, total/partiel, mode, référence, date)
- [ ] Relevé PDF avec logo
- [ ] Immutabilité + contre-écriture (FinancialLedgerEntry)
- [ ] Pas comptabilité légale certifiée

## IA (2 fonctions)
- [ ] Lecture adresse tunisienne (LLM + Zod + liste officielle, suggestion confirmée par user, pas auto-enregistrement faible confiance)
- [ ] Score risque échec (règles explicables, pas simulation, "données insuffisantes" si pas assez)

## Page d'accueil publique
- [ ] Une page par société, branding dynamique
- [ ] En-tête logo + bouton Connexion
- [ ] Champ de suivi fonctionnel
- [ ] Services, comment ça marche, zones, FAQ, contact
- [ ] Pied de page infos légales
- [ ] CGU + confidentialité (contenu à compléter par société)

## Soft delete & corbeille
- [ ] deletedBy, deleted, deletedAt, createdAt, updatedAt
- [ ] Pas de DELETE physique
- [ ] Listes : deleted = false uniquement
- [ ] Corbeille (consulter, rechercher, restaurer, qui/quand)
- [ ] Restauration après vérification conflits
- [ ] Pas de cascade destructrice
- [ ] Suppression définitive super admin (ERASE, journalisation, vérif dépendances, refusée financière/audit)

## Base de données (~20 modèles)
- [ ] Company, CompanySetting, NumberSequence
- [ ] User, Role, Permission, RolePermission, Session, LoginAttempt, AuditLog
- [ ] Client, ClientPricing
- [ ] Shipment, ShipmentEvent, ShipmentAssignment, DeliveryAttempt, ShipmentProof, ImportBatch
- [ ] Driver
- [ ] CODTransaction, CashCollection, CashCollectionItem, ClientSettlement, FinancialLedgerEntry
- [ ] Governorate, Delegation
- [ ] Index composés (companyId, deleted, status, createdAt)
- [ ] Unicité (companyId, trackingNumber)
- [ ] Transactions multi-tables
- [ ] Migrations versionnées, seed rôles/permissions/gouvernorats, seed démo identifié

## Livrables
- [ ] Code source complet (frontend + backend)
- [ ] Schéma Prisma, migrations, seeds
- [ ] Comptes démo
- [ ] Landing, tracking public, dashboard, boutique, livreur PWA, COD/caisse, corbeille, 2 IA
- [ ] Tests automatisés, Swagger, docs installation/déploiement, .env.example, Docker Compose, README

## Tests obligatoires (14 cas)
- [ ] 1. Deux sociétés + deux admins indépendants
- [ ] 2. Accès croisé inter-sociétés échoue (tous)
- [ ] 3. Créer boutique, colis, affecter livreur
- [ ] 4. Transitions statuts valides + invalides
- [ ] 5. Livraison COD, calcul net dû selon feePayer
- [ ] 6. Idempotence (même action 2x = 1 enregistrement)
- [ ] 7. Remise caisse avec écart → validation → modif refusée
- [ ] 8. Règlement partiel puis total boutique
- [ ] 9. Contre-écriture au lieu de modif
- [ ] 10. Soft delete, corbeille, restauration
- [ ] 11. Suppression définitive refusée sans autorisation + sur financière
- [ ] 12. Permissions par rôle (livreur ne voit pas colis autre)
- [ ] 13. Tracking public : pas données sensibles + débit limité
- [ ] 14. Playwright : boutique crée colis → livreur livre → finance valide caisse
