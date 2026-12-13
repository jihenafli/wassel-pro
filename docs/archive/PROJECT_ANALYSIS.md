# PROJECT_ANALYSIS.md
# WASSEL PRO MVP — Analyse des besoins

## 1. Contexte
Produit SaaS multi-tenant de gestion de livraison pour sociétés de livraison indépendantes (marché Tunisie).
Promesse : suivre chaque colis et chaque dinar du COD en temps réel.

## 2. Rôles utilisateurs
| Rôle | Portée |
|------|--------|
| PLATFORM_SUPER_ADMIN | Crée/suspend sociétés, abonnements. Pas d'accès aux données privées sans journalisation. |
| COMPANY_ADMIN | Gère toute sa société. |
| DISPATCHER | Colis, affectations, livreurs. |
| FINANCE | Caisse, règlements, rapports financiers. |
| DRIVER | Ses colis, sa caisse, preuves, QR. |
| CLIENT (boutique) | Ses colis, COD, relevés. |

## 3. Modules fonctionnels (MVP)
1. Multi-tenant + isolation stricte (companyId sur toute table métier, RLS PostgreSQL).
2. Branding par société (logo, 2 couleurs, variables CSS).
3. Authentification (cookies HTTP-only, Argon2id, rate limiting).
4. Colis : CRUD, workflow de statuts, historique immuable (ShipmentEvent).
5. Étiquettes PDF avec QR code.
6. Tracking public (sans auth, rate limit par IP).
7. Espace boutique (client) : créer colis, import CSV, suivi, COD, relevés.
8. Espace livreur mobile PWA : liste colis, appel, itinéraire, scan QR, livraison/COD, échec, photo, caisse. Idempotence.
9. COD, caisse livreur, règlements boutiques (cœur du produit).
10. Dashboard admin (données réelles, graphiques).
11. Soft delete + corbeille.
12. 2 fonctions IA : lecture d'adresses tunisiennes, score de risque d'échec.
13. Page d'accueil publique avec champ de suivi.

## 4. Exclus du MVP
Gestion flotte/GPS, optimisation tournées, notifications SMS/email, comptabilité certifiée, API e-commerce, domaines personnalisés, multi-langue complet, mode sombre, transferts inter-agences.

## 5. Contraintes techniques
- Montants en millimes (entiers), devise TND, fuseau Africa/Tunis.
- Tracking number unique par société, non prévisible (séquence + suffixe aléatoire).
- Pas de DELETE physique (soft delete).
- Contre-écriture pour corrections financières (FinancialLedgerEntry).
- Idempotence sur actions changement statut/montant.
- Séparation client (frontend) ne fournit jamais le companyId.

## 6. Stack
Monorepo Turborepo : apps/web (Next.js App Router, TS, Tailwind, shadcn/ui), apps/api (NestJS, REST, Swagger), packages/database (Prisma), packages/shared (types, Zod, règles COD). PostgreSQL, Redis (BullMQ si nécessaire), S3-compatible stockage. Docker Compose. Tests Jest/Supertest/Playwright.

## 7. Hypothèses
- Clé LLM configurée par variable d'environnement (fonctions IA réelles si clé présente, sinon message "données insuffisantes"/config requise).
- Stockage S3 configurable (MinIO en dev, S3 en prod).
- Seed de démonstration clairement identifié comme fictif.
