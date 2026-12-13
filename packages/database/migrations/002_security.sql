-- ============================================================================
-- WASSEL PRO — Sécurité : triggers, immuabilité, rôle applicatif, RLS, fonctions publiques
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. updated_at automatique
-- ----------------------------------------------------------------------------
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['companies','company_settings','number_sequences','users','clients','client_pricing',
                           'drivers','shipments','cod_transactions','client_settlements']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t || '_updated_at', t);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Immuabilité : historique, journal, audit et écritures validées ne se modifient jamais
-- ----------------------------------------------------------------------------
CREATE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La table % est en écriture seule : modification et suppression interdites (utilisez une contre-écriture)', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['shipment_events','audit_logs','financial_ledger_entries','settlement_payments',
                           'cash_collections','cash_collection_items','client_settlement_items']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION forbid_mutation()', t || '_immutable', t);
  END LOOP;
END $$;

-- Aucune suppression physique des données métier (suppression logique uniquement).
CREATE FUNCTION forbid_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Suppression physique interdite sur % : utilisez la suppression logique', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['companies','users','clients','drivers','shipments','cod_transactions','client_settlements']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION forbid_delete()', t || '_no_delete', t);
  END LOOP;
END $$;

-- Les montants d'un encaissement COD ne changent jamais ; seul son statut avance.
CREATE FUNCTION guard_cod_transaction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.amount_collected <> OLD.amount_collected OR NEW.cod_amount <> OLD.cod_amount
     OR NEW.delivery_fee <> OLD.delivery_fee OR NEW.net_due_client <> OLD.net_due_client
     OR NEW.company_kept <> OLD.company_kept OR NEW.shipment_id <> OLD.shipment_id OR NEW.driver_id <> OLD.driver_id THEN
    RAISE EXCEPTION 'Les montants d''un encaissement COD sont immuables' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF OLD.status = 'SETTLED' AND NEW.status <> 'SETTLED' THEN
    RAISE EXCEPTION 'Un encaissement déjà réglé à la boutique ne peut plus changer de statut' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF OLD.status = 'REMITTED' AND NEW.status = 'COLLECTED' THEN
    RAISE EXCEPTION 'Une remise de caisse validée ne peut pas être annulée' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cod_transactions_guard BEFORE UPDATE ON cod_transactions FOR EACH ROW EXECUTE FUNCTION guard_cod_transaction();

-- Un règlement ne peut que progresser : net dû figé, montant payé croissant.
CREATE FUNCTION guard_settlement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.net_due <> OLD.net_due OR NEW.client_id <> OLD.client_id OR NEW.reference <> OLD.reference THEN
    RAISE EXCEPTION 'Un règlement validé n''est pas modifiable' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.amount_paid < OLD.amount_paid THEN
    RAISE EXCEPTION 'Le montant payé ne peut pas diminuer' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER client_settlements_guard BEFORE UPDATE ON client_settlements FOR EACH ROW EXECUTE FUNCTION guard_settlement();

-- ----------------------------------------------------------------------------
-- 3. Rôle applicatif (non propriétaire, sans BYPASSRLS) : l'API s'y connecte
--    Le mot de passe est défini par le script de migration (APP_DB_PASSWORD).
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wassel_app') THEN
    CREATE ROLE wassel_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO wassel_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO wassel_app;
-- Tables à écriture seule : pas d'UPDATE possible, même par erreur applicative.
REVOKE UPDATE ON shipment_events, audit_logs, financial_ledger_entries, settlement_payments,
                 cash_collections, cash_collection_items, client_settlement_items FROM wassel_app;
-- Référentiels et catalogue de permissions : lecture seule pour l'application.
REVOKE INSERT, UPDATE ON permissions, governorates, delegations FROM wassel_app;
-- Seules ces tables techniques peuvent perdre des lignes.
GRANT DELETE ON sessions, password_reset_tokens, idempotency_keys, user_roles, role_permissions TO wassel_app;

-- ----------------------------------------------------------------------------
-- 4. Row Level Security : filtrage par société en complément de l'isolation applicative
-- ----------------------------------------------------------------------------
CREATE FUNCTION app_company_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.current_company_id', true), '')::uuid
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['company_settings','number_sequences','users','roles','role_permissions','user_roles',
    'sessions','password_reset_tokens','audit_logs','clients','client_pricing','drivers','shipments','shipment_events',
    'shipment_assignments','delivery_attempts','shipment_proofs','import_batches','idempotency_keys','cod_transactions',
    'cash_collections','cash_collection_items','client_settlements','client_settlement_items','settlement_payments',
    'financial_ledger_entries']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id = app_company_id()) WITH CHECK (company_id = app_company_id())', t);
  END LOOP;
END $$;

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON companies USING (id = app_company_id()) WITH CHECK (id = app_company_id());

-- ----------------------------------------------------------------------------
-- 5. Fonctions SECURITY DEFINER : seules portes d'accès avant authentification
--    (connexion, réinitialisation de mot de passe, suivi public, branding public).
-- ----------------------------------------------------------------------------
CREATE FUNCTION auth_find_user(p_email text)
RETURNS TABLE (user_id uuid, company_id uuid, email text, password_hash text, first_name text, last_name text,
               company_slug text, company_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.company_id, u.email, u.password_hash, u.first_name, u.last_name, c.slug, c.name
  FROM users u JOIN companies c ON c.id = u.company_id
  WHERE lower(u.email) = lower(p_email)
    AND u.deleted = false AND u.is_active = true AND c.is_active = true AND c.deleted = false
  LIMIT 1
$$;

CREATE FUNCTION auth_request_password_reset(p_email text, p_token_hash text, p_expires_at timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE u record;
BEGIN
  SELECT id, company_id INTO u FROM users
   WHERE lower(email) = lower(p_email) AND deleted = false AND is_active = true LIMIT 1;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO password_reset_tokens (company_id, user_id, token_hash, expires_at)
  VALUES (u.company_id, u.id, p_token_hash, p_expires_at);
  RETURN true;
END $$;

CREATE FUNCTION auth_reset_password(p_token_hash text, p_password_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE t record;
BEGIN
  SELECT id, user_id INTO t FROM password_reset_tokens
   WHERE token_hash = p_token_hash AND used_at IS NULL AND expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE users SET password_hash = p_password_hash WHERE id = t.user_id;
  UPDATE password_reset_tokens SET used_at = now() WHERE id = t.id;
  DELETE FROM sessions WHERE user_id = t.user_id;     -- toutes les sessions sont révoquées
  RETURN true;
END $$;

-- Suivi public : ne renvoie JAMAIS de montant, de livreur, de boutique ni de données d'un autre colis.
CREATE FUNCTION public_track(p_tracking text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'trackingNumber', s.tracking_number,
    'status', s.status,
    'governorate', s.governorate,
    'createdAt', s.created_at,
    'updatedAt', s.updated_at,
    'company', jsonb_build_object('name', c.name, 'slug', c.slug, 'logoUrl', c.logo_url,
               'primaryColor', c.primary_color, 'secondaryColor', c.secondary_color),
    'events', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('status', e.new_status, 'reason', e.reason, 'at', e.created_at) ORDER BY e.created_at)
      FROM shipment_events e WHERE e.shipment_id = s.id), '[]'::jsonb)
  )
  FROM shipments s JOIN companies c ON c.id = s.company_id
  WHERE s.tracking_number = upper(trim(p_tracking)) AND s.deleted = false AND c.is_active = true
  LIMIT 1
$$;

CREATE FUNCTION public_company_branding(p_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object('name', name, 'slug', slug, 'logoUrl', logo_url,
         'primaryColor', primary_color, 'secondaryColor', secondary_color,
         'email', email, 'phone', phone, 'address', address, 'city', city)
  FROM companies WHERE slug = lower(p_slug) AND is_active = true AND deleted = false
$$;

REVOKE ALL ON FUNCTION auth_find_user(text), auth_request_password_reset(text, text, timestamptz),
  auth_reset_password(text, text), public_track(text), public_company_branding(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_user(text), auth_request_password_reset(text, text, timestamptz),
  auth_reset_password(text, text), public_track(text), public_company_branding(text) TO wassel_app;
