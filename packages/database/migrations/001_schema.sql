-- ============================================================================
-- WASSEL PRO — Schéma de base de données (PostgreSQL 14+)
-- Source de vérité du modèle de données. Conventions :
--   * tables et colonnes en snake_case (le code TypeScript convertit en camelCase)
--   * montants en millimes, entiers (1 DT = 1000 millimes)
--   * toute table métier possède company_id (isolation multi-tenant)
--   * suppression logique : deleted / deleted_at / deleted_by (aucun DELETE physique métier)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- 1. SaaS : sociétés, paramètres, séquences
-- ----------------------------------------------------------------------------
CREATE TABLE companies (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  trade_name       text,
  slug             text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  email            text,
  phone            text,
  address          text,
  city             text,
  governorate      text,
  tax_identifier   text,
  logo_url         text,
  primary_color    text NOT NULL DEFAULT '#101D35' CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color  text NOT NULL DEFAULT '#16B8A6' CHECK (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  currency         text NOT NULL DEFAULT 'TND',
  timezone         text NOT NULL DEFAULT 'Africa/Tunis',
  is_active        boolean NOT NULL DEFAULT true,
  deleted          boolean NOT NULL DEFAULT false,
  deleted_at       timestamptz,
  deleted_by       uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_settings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id          uuid NOT NULL UNIQUE REFERENCES companies(id),
  allow_cod           boolean NOT NULL DEFAULT true,
  default_delivery_fee integer NOT NULL DEFAULT 0 CHECK (default_delivery_fee >= 0),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE number_sequences (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  name        text NOT NULL,
  prefix      text NOT NULL DEFAULT 'WSL',
  current     bigint NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

-- ----------------------------------------------------------------------------
-- 2. Sécurité : utilisateurs, rôles, permissions, sessions, audit
-- ----------------------------------------------------------------------------
CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES companies(id),
  email          text NOT NULL,
  password_hash  text NOT NULL,
  first_name     text,
  last_name      text,
  phone          text,
  client_id      uuid,                      -- rempli pour les comptes boutique (rôle CLIENT)
  is_active      boolean NOT NULL DEFAULT true,
  email_verified boolean NOT NULL DEFAULT false,
  last_login_at  timestamptz,
  deleted        boolean NOT NULL DEFAULT false,
  deleted_at     timestamptz,
  deleted_by     uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));
CREATE INDEX users_company_idx ON users (company_id) WHERE deleted = false;

CREATE TABLE permissions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text NOT NULL UNIQUE,
  description text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  key         text NOT NULL,
  label       text NOT NULL,
  is_system   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, key)
);

CREATE TABLE role_permissions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES companies(id),
  role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  UNIQUE (role_id, permission_id)
);

CREATE TABLE user_roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id     uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role_id)
);

CREATE TABLE sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,         -- SHA-256 du jeton ; le jeton en clair n'est jamais stocké
  expires_at  timestamptz NOT NULL,
  ip_address  text,
  user_agent  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE password_reset_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Tentatives de connexion : table technique, hors périmètre tenant (utilisée avant authentification).
CREATE TABLE login_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text NOT NULL,
  ip_address   text,
  success      boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_lookup_idx ON login_attempts (lower(email), attempted_at DESC);

CREATE TABLE audit_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  actor_id    uuid,
  action      text NOT NULL,
  entity      text NOT NULL,
  entity_id   uuid,
  metadata    jsonb,
  ip_address  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_company_idx ON audit_logs (company_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. Référentiels (communs à toutes les sociétés, lecture seule pour l'application)
-- ----------------------------------------------------------------------------
CREATE TABLE governorates (
  id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name  text NOT NULL UNIQUE,
  code  text
);

CREATE TABLE delegations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  governorate_id  uuid NOT NULL REFERENCES governorates(id),
  name            text NOT NULL,
  UNIQUE (governorate_id, name)
);

-- ----------------------------------------------------------------------------
-- 4. Clients (boutiques) et livreurs
-- ----------------------------------------------------------------------------
CREATE TABLE clients (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES companies(id),
  name           text NOT NULL,
  trade_name     text,
  email          text,
  phone          text,
  address        text,
  city           text,
  governorate    text,
  tax_identifier text,
  is_active      boolean NOT NULL DEFAULT true,
  deleted        boolean NOT NULL DEFAULT false,
  deleted_at     timestamptz,
  deleted_by     uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);
CREATE INDEX clients_company_idx ON clients (company_id, deleted);

ALTER TABLE users ADD CONSTRAINT users_client_fk FOREIGN KEY (client_id) REFERENCES clients(id);

CREATE TABLE client_pricing (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id   uuid NOT NULL REFERENCES companies(id),
  client_id    uuid NOT NULL,
  governorate  text NOT NULL,
  delivery_fee integer NOT NULL CHECK (delivery_fee >= 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id),
  UNIQUE (client_id, governorate)
);

CREATE TABLE drivers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  user_id     uuid REFERENCES users(id),
  first_name  text NOT NULL,
  last_name   text NOT NULL,
  phone       text NOT NULL,
  email       text,
  license_no  text,
  is_active   boolean NOT NULL DEFAULT true,
  deleted     boolean NOT NULL DEFAULT false,
  deleted_at  timestamptz,
  deleted_by  uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);
CREATE INDEX drivers_company_idx ON drivers (company_id, deleted);
CREATE UNIQUE INDEX drivers_user_unique ON drivers (user_id) WHERE user_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 5. Opérations : colis
-- Les clés étrangères composites (company_id, x_id) interdisent qu'un colis
-- référence une boutique ou un livreur d'une autre société.
-- ----------------------------------------------------------------------------
CREATE TABLE shipments (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id         uuid NOT NULL REFERENCES companies(id),
  tracking_number    text NOT NULL,
  client_id          uuid,
  recipient_name     text NOT NULL,
  recipient_phone    text NOT NULL,
  recipient_phone2   text,
  governorate        text NOT NULL,
  delegation         text,
  address            text NOT NULL,
  description        text,
  weight_kg          numeric(8,2),
  declared_value     integer CHECK (declared_value >= 0),
  cod_amount         integer NOT NULL DEFAULT 0 CHECK (cod_amount >= 0),
  delivery_fee       integer NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  fee_payer          text NOT NULL DEFAULT 'RECIPIENT' CHECK (fee_payer IN ('SENDER','RECIPIENT')),
  instructions       text,
  scheduled_for      date,
  status             text NOT NULL DEFAULT 'CREATED' CHECK (status IN
                       ('CREATED','PICKED_UP','AT_WAREHOUSE','OUT_FOR_DELIVERY','DELIVERED','DELIVERY_FAILED','RETURNED','CANCELLED')),
  assigned_driver_id uuid,
  created_by         uuid REFERENCES users(id),
  deleted            boolean NOT NULL DEFAULT false,
  deleted_at         timestamptz,
  deleted_by         uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, tracking_number),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id),
  FOREIGN KEY (company_id, assigned_driver_id) REFERENCES drivers (company_id, id)
);
CREATE INDEX shipments_list_idx ON shipments (company_id, deleted, status, created_at DESC);
CREATE INDEX shipments_driver_idx ON shipments (company_id, assigned_driver_id) WHERE deleted = false;
CREATE INDEX shipments_client_idx ON shipments (company_id, client_id) WHERE deleted = false;
CREATE INDEX shipments_tracking_idx ON shipments (tracking_number);

CREATE TABLE shipment_events (        -- historique immuable (voir triggers)
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id   uuid NOT NULL REFERENCES companies(id),
  shipment_id  uuid NOT NULL,
  old_status   text,
  new_status   text NOT NULL,
  user_id      uuid,
  driver_id    uuid,
  reason       text,
  comment      text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, shipment_id) REFERENCES shipments (company_id, id)
);
CREATE INDEX shipment_events_shipment_idx ON shipment_events (shipment_id, created_at);

CREATE TABLE shipment_assignments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES companies(id),
  shipment_id    uuid NOT NULL,
  driver_id      uuid NOT NULL,
  assigned_by    uuid,
  assigned_at    timestamptz NOT NULL DEFAULT now(),
  unassigned_at  timestamptz,
  FOREIGN KEY (company_id, shipment_id) REFERENCES shipments (company_id, id),
  FOREIGN KEY (company_id, driver_id) REFERENCES drivers (company_id, id)
);
CREATE INDEX shipment_assignments_shipment_idx ON shipment_assignments (shipment_id);

CREATE TABLE delivery_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id   uuid NOT NULL REFERENCES companies(id),
  shipment_id  uuid NOT NULL,
  driver_id    uuid,
  success      boolean NOT NULL,
  reason       text,
  note         text,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, shipment_id) REFERENCES shipments (company_id, id)
);
CREATE INDEX delivery_attempts_shipment_idx ON delivery_attempts (shipment_id);

CREATE TABLE shipment_proofs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES companies(id),
  shipment_id   uuid NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('PHOTO','SIGNATURE')),
  url           text NOT NULL,
  uploaded_by   uuid,
  uploaded_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, shipment_id) REFERENCES shipments (company_id, id)
);

CREATE TABLE import_batches (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES companies(id),
  file_name     text NOT NULL,
  total_rows    integer NOT NULL DEFAULT 0,
  success_rows  integer NOT NULL DEFAULT 0,
  rejected_rows integer NOT NULL DEFAULT 0,
  report        jsonb,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Idempotence des actions qui changent un statut ou un montant (réseau instable côté livreur).
CREATE TABLE idempotency_keys (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  scope       text NOT NULL,
  key         text NOT NULL,
  response    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, scope, key)
);

-- ----------------------------------------------------------------------------
-- 6. Finance : COD, caisse livreur, règlement des boutiques, journal
-- ----------------------------------------------------------------------------
CREATE TABLE cod_transactions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id       uuid NOT NULL REFERENCES companies(id),
  shipment_id      uuid NOT NULL,
  driver_id        uuid NOT NULL,
  client_id        uuid,
  amount_collected integer NOT NULL CHECK (amount_collected >= 0),
  cod_amount       integer NOT NULL CHECK (cod_amount >= 0),
  delivery_fee     integer NOT NULL CHECK (delivery_fee >= 0),
  company_kept     integer NOT NULL CHECK (company_kept >= 0),
  net_due_client   integer NOT NULL CHECK (net_due_client >= 0),
  -- COLLECTED : cash chez le livreur · REMITTED : remis à la société · SETTLED : inclus dans un règlement boutique
  status           text NOT NULL DEFAULT 'COLLECTED' CHECK (status IN ('COLLECTED','REMITTED','SETTLED')),
  collected_at     timestamptz NOT NULL DEFAULT now(),
  remitted_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shipment_id),                       -- un colis ne peut être encaissé qu'une fois
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, shipment_id) REFERENCES shipments (company_id, id),
  FOREIGN KEY (company_id, driver_id) REFERENCES drivers (company_id, id),
  FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id)
);
CREATE INDEX cod_tx_driver_idx ON cod_transactions (company_id, driver_id, status);
CREATE INDEX cod_tx_client_idx ON cod_transactions (company_id, client_id, status);

CREATE TABLE cash_collections (           -- remise de caisse d'un livreur
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id       uuid NOT NULL REFERENCES companies(id),
  reference        text NOT NULL,
  driver_id        uuid NOT NULL,
  expected_amount  integer NOT NULL CHECK (expected_amount >= 0),
  received_amount  integer NOT NULL CHECK (received_amount >= 0),
  variance         integer NOT NULL,                   -- reçu − attendu
  note             text,
  status           text NOT NULL DEFAULT 'VALIDATED' CHECK (status IN ('VALIDATED')),
  created_by       uuid NOT NULL REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, reference),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, driver_id) REFERENCES drivers (company_id, id)
);

CREATE TABLE cash_collection_items (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id          uuid NOT NULL REFERENCES companies(id),
  collection_id       uuid NOT NULL,
  cod_transaction_id  uuid NOT NULL UNIQUE,
  amount              integer NOT NULL CHECK (amount >= 0),
  FOREIGN KEY (company_id, collection_id) REFERENCES cash_collections (company_id, id),
  FOREIGN KEY (company_id, cod_transaction_id) REFERENCES cod_transactions (company_id, id)
);

CREATE TABLE client_settlements (         -- règlement d'une boutique
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES companies(id),
  reference     text NOT NULL,
  client_id     uuid NOT NULL,
  net_due       integer NOT NULL CHECK (net_due >= 0),
  amount_paid   integer NOT NULL DEFAULT 0 CHECK (amount_paid >= 0 AND amount_paid <= net_due),
  status        text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PARTIAL','PAID')),
  created_by    uuid NOT NULL REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, reference),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id)
);

CREATE TABLE client_settlement_items (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id          uuid NOT NULL REFERENCES companies(id),
  settlement_id       uuid NOT NULL,
  cod_transaction_id  uuid NOT NULL UNIQUE,
  amount              integer NOT NULL CHECK (amount >= 0),
  FOREIGN KEY (company_id, settlement_id) REFERENCES client_settlements (company_id, id),
  FOREIGN KEY (company_id, cod_transaction_id) REFERENCES cod_transactions (company_id, id)
);

CREATE TABLE settlement_payments (        -- paiements partiels ou totaux (immuables)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES companies(id),
  settlement_id uuid NOT NULL,
  amount        integer NOT NULL CHECK (amount > 0),
  mode          text NOT NULL CHECK (mode IN ('CASH','TRANSFER')),
  reference     text,
  paid_at       timestamptz NOT NULL DEFAULT now(),
  created_by    uuid NOT NULL REFERENCES users(id),
  FOREIGN KEY (company_id, settlement_id) REFERENCES client_settlements (company_id, id)
);

CREATE TABLE financial_ledger_entries (   -- journal immuable : une erreur se corrige par contre-écriture
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id          uuid NOT NULL REFERENCES companies(id),
  reference           text NOT NULL,
  kind                text NOT NULL CHECK (kind IN
                        ('COD_COLLECTED','CASH_REMITTED','CASH_VARIANCE','CLIENT_PAYMENT','REVERSAL')),
  amount              integer NOT NULL,                -- signé : + entrée de fonds, − sortie / correction
  description         text,
  entity              text,
  entity_id           uuid,
  reverses_entry_id   uuid UNIQUE REFERENCES financial_ledger_entries(id),
  author_id           uuid NOT NULL REFERENCES users(id),
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, reference)
);
CREATE INDEX ledger_company_idx ON financial_ledger_entries (company_id, created_at DESC);
CREATE INDEX ledger_entity_idx ON financial_ledger_entries (entity, entity_id);
