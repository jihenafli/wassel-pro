# Base de données

Source de vérité : `packages/database/migrations/*.sql` (SQL-first, versionné via la table `schema_migrations`).
Conventions : snake_case, montants en millimes (entiers), `company_id` sur toute table métier, suppression logique (`deleted`, `deleted_at`, `deleted_by`).

| Domaine | Tables |
|---|---|
| SaaS | `companies`, `company_settings`, `number_sequences` |
| Sécurité | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `password_reset_tokens`, `login_attempts`, `audit_logs` |
| Référentiels (communs) | `governorates`, `delegations` |
| Boutiques / livreurs | `clients`, `client_pricing`, `drivers` |
| Opérations | `shipments`, `shipment_events` (immuable), `shipment_assignments`, `delivery_attempts`, `shipment_proofs`, `import_batches`, `idempotency_keys` |
| Planning et GPS | `driver_plan_items` (retrait tracé, jamais supprimé), `driver_locations` (écriture seule) ; `shipment_events.lat/lng` |
| Comptes et contrôle | `driver_shifts` (services), `alert_acknowledgements`, `company_logos` ; `users.approval_status`, `company_settings.idle_alert_hour` |
| Finance | `cod_transactions`, `cash_collections`, `cash_collection_items`, `client_settlements`, `client_settlement_items`, `settlement_payments`, `financial_ledger_entries` (immuable) |

Fichiers :
- `001_schema.sql` — tables, contraintes, index (dont `(company_id, tracking_number)` unique et index composés).
- `002_security.sql` — triggers d'immuabilité, interdiction de DELETE physique, rôle `wassel_app`, RLS, fonctions publiques.
- `003_planning_gps.sql` — planning journalier, positions GPS, lieu des événements.
- `004_accounts_shifts_alerts.sql` — statut d'approbation des comptes, services des livreurs, alertes traitées, logos, heure d'alerte.
- `src/reference-data.ts` — permissions, gouvernorats et délégations (rejouable).
- `src/seed.ts` — données de **démonstration fictives** (deux sociétés).

Deux connexions : `DATABASE_ADMIN_URL` (propriétaire : migrations/seed seulement) et `DATABASE_URL` (rôle `wassel_app` : l'API).

> Prisma : le schéma Prisma précédent ne correspondait pas au code (l'API exécutait du SQL direct avec d'autres noms de colonnes). Il a été retiré au profit de migrations SQL cohérentes. Pour obtenir un `schema.prisma` fidèle : `npx prisma db pull` sur une base migrée.
