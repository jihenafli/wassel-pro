# Architecture

```
navigateur ──► Next.js (3000) ──/api/* (rewrite, même origine)──► NestJS (4000) ──► PostgreSQL
                  cookies session HTTP-only + CSRF                 rôle wassel_app + RLS
```

## Principes
- **Une seule origine côté navigateur** : Next relaie `/api/*` vers l'API. Pas de CORS, cookies `HttpOnly` / `SameSite=Lax` / `Secure` en production, double-submit CSRF (`x-csrf-token`).
- **Sécurité par défaut** : `SessionGuard` global (toute route exige une session sauf `@Public()`), `PermissionsGuard` global (`@RequirePermissions`). Le `companyId` vient toujours de la session.
- **Session révocable** : JWT signé + ligne `sessions` (hash SHA-256 du jeton). Déconnexion / changement de mot de passe révoquent.
- **Isolation multi-tenant en trois couches** : (1) `DbService.tenant()` positionne `app.current_company_id` pour la transaction ; (2) Row Level Security PostgreSQL sur toutes les tables métier, avec un rôle applicatif `wassel_app` non propriétaire ; (3) clés étrangères composites `(company_id, id)` : un colis ne peut pas référencer la boutique d'une autre société.
- **Avant authentification** (login, reset, suivi public, branding public) : uniquement des fonctions `SECURITY DEFINER` étroites (`auth_find_user`, `public_track`…).
- **Règles métier uniques** dans `packages/shared` : calcul COD, workflow de statuts, permissions, schémas Zod (utilisés par l'API ET les formulaires web).
- **Finance** : montants en millimes entiers ; encaissements, remises de caisse, règlements et journal sont **immuables** (triggers). Corrections = contre-écritures.

## Modules API (`apps/api/src`)
`auth` · `companies` · `users` · `clients` · `drivers` · `shipments` · `finance` · `tracking` · `dashboard` · `ai` · `labels` · `import` · `trash` · `audit` · `reference`

## Frontend (`apps/web`)
- `app/` pages publiques (accueil, suivi, auth, légal, `/c/[slug]` page publique d'une société) ; `app/c/[slug]/(app)/` console authentifiée.
- Branding dynamique : `--brand-primary` / `--brand-secondary` appliqués depuis la session ; aucune couleur de société dans les composants.
- Espace livreur mobile : `/c/[slug]/driver` (PWA installable : manifest + service worker minimal).
