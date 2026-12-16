-- ============================================================================
-- WASSEL PRO — Inscription par type de compte, service du livreur, alertes de contrôle
-- ============================================================================

-- 1. Validation des comptes boutique / livreur par la société
ALTER TABLE users ADD COLUMN approval_status text NOT NULL DEFAULT 'APPROVED'
  CHECK (approval_status IN ('APPROVED', 'PENDING', 'REJECTED'));
CREATE INDEX users_pending_idx ON users (company_id) WHERE approval_status = 'PENDING' AND deleted = false;

-- 2. Heure (Tunisie) après laquelle un livreur sans aucune livraison déclenche une alerte
ALTER TABLE company_settings ADD COLUMN idle_alert_hour integer NOT NULL DEFAULT 13
  CHECK (idle_alert_hour BETWEEN 0 AND 23);

-- 3. Journées de service des livreurs : le GPS n'est actif que pendant un service ouvert
CREATE TABLE driver_shifts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id),
  driver_id   uuid NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT now(),
  ended_at    timestamptz,
  FOREIGN KEY (company_id, driver_id) REFERENCES drivers (company_id, id)
);
CREATE UNIQUE INDEX driver_shifts_one_open ON driver_shifts (driver_id) WHERE ended_at IS NULL;
CREATE INDEX driver_shifts_day_idx ON driver_shifts (company_id, driver_id, started_at DESC);

CREATE FUNCTION guard_shift() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.ended_at IS NOT NULL OR NEW.driver_id <> OLD.driver_id OR NEW.started_at <> OLD.started_at THEN
    RAISE EXCEPTION 'Une journée de service terminée ne se modifie pas' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER driver_shifts_guard BEFORE UPDATE ON driver_shifts FOR EACH ROW EXECUTE FUNCTION guard_shift();
CREATE TRIGGER driver_shifts_no_delete BEFORE DELETE ON driver_shifts FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- 4. Alertes traitées (traçabilité : qui a marqué quoi comme traité, quel jour)
CREATE TABLE alert_acknowledgements (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id       uuid NOT NULL REFERENCES companies(id),
  alert_key        text NOT NULL,
  day              date NOT NULL,
  acknowledged_by  uuid NOT NULL REFERENCES users(id),
  acknowledged_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, alert_key, day)
);
CREATE TRIGGER alert_acknowledgements_immutable BEFORE UPDATE OR DELETE ON alert_acknowledgements FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['driver_shifts', 'alert_acknowledgements'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id = app_company_id()) WITH CHECK (company_id = app_company_id())', t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE ON driver_shifts TO wassel_app;
GRANT SELECT, INSERT ON alert_acknowledgements TO wassel_app;

-- 5. Connexion : renvoie aussi l'état du compte (le service décide du message après vérification du mot de passe)
DROP FUNCTION auth_find_user(text);
CREATE FUNCTION auth_find_user(p_email text)
RETURNS TABLE (user_id uuid, company_id uuid, email text, password_hash text, first_name text, last_name text,
               company_slug text, company_name text, approval_status text, is_active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.company_id, u.email, u.password_hash, u.first_name, u.last_name, c.slug, c.name, u.approval_status, u.is_active
  FROM users u JOIN companies c ON c.id = u.company_id
  WHERE lower(u.email) = lower(p_email) AND u.deleted = false AND c.is_active = true AND c.deleted = false
  LIMIT 1
$$;

-- 6. Inscription livreur / boutique : retrouver la société à partir de son code (slug)
CREATE FUNCTION public_company_id(p_slug text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT id FROM companies WHERE slug = lower(trim(p_slug)) AND is_active = true AND deleted = false
$$;

-- 7. Logo de la société : stocké en base, servi publiquement (aucun service de fichiers externe requis)
CREATE TABLE company_logos (
  company_id  uuid PRIMARY KEY REFERENCES companies(id),
  mime        text NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp')),
  data        bytea NOT NULL CHECK (octet_length(data) <= 250000),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE company_logos ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON company_logos USING (company_id = app_company_id()) WITH CHECK (company_id = app_company_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON company_logos TO wassel_app;

CREATE FUNCTION public_company_logo(p_slug text) RETURNS TABLE (mime text, data bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT l.mime, l.data FROM company_logos l JOIN companies c ON c.id = l.company_id
   WHERE c.slug = lower(trim(p_slug)) AND c.is_active = true AND c.deleted = false
$$;

REVOKE ALL ON FUNCTION auth_find_user(text), public_company_id(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public_company_logo(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_company_logo(text) TO wassel_app;
GRANT EXECUTE ON FUNCTION auth_find_user(text), public_company_id(text) TO wassel_app;
