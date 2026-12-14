-- ============================================================================
-- WASSEL PRO — Planning journalier des livreurs et suivi GPS (traçabilité)
-- ============================================================================

-- Position GPS facultative enregistrée à chaque changement de statut (preuve de lieu).
ALTER TABLE shipment_events ADD COLUMN lat double precision, ADD COLUMN lng double precision;

-- Planning : quel colis un livreur prévoit de traiter quel jour. Rien n'est jamais supprimé :
-- retirer un colis du planning renseigne removed_at / removed_by (historique conservé).
CREATE TABLE driver_plan_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id   uuid NOT NULL REFERENCES companies(id),
  driver_id    uuid NOT NULL,
  shipment_id  uuid NOT NULL,
  plan_date    date NOT NULL,
  position     integer NOT NULL DEFAULT 0,
  added_by     uuid NOT NULL REFERENCES users(id),
  added_at     timestamptz NOT NULL DEFAULT now(),
  removed_at   timestamptz,
  removed_by   uuid REFERENCES users(id),
  FOREIGN KEY (company_id, driver_id) REFERENCES drivers (company_id, id),
  FOREIGN KEY (company_id, shipment_id) REFERENCES shipments (company_id, id)
);
-- Un colis n'a qu'une seule planification active à la fois.
CREATE UNIQUE INDEX driver_plan_active_shipment ON driver_plan_items (shipment_id) WHERE removed_at IS NULL;
CREATE INDEX driver_plan_day_idx ON driver_plan_items (company_id, plan_date, driver_id);

-- Seuls removed_at / removed_by peuvent changer après création.
CREATE FUNCTION guard_plan_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.driver_id <> OLD.driver_id OR NEW.shipment_id <> OLD.shipment_id OR NEW.plan_date <> OLD.plan_date
     OR NEW.added_by <> OLD.added_by OR NEW.added_at <> OLD.added_at THEN
    RAISE EXCEPTION 'Une ligne de planning ne se modifie pas : retirez-la puis ajoutez-la à nouveau' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF OLD.removed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Une ligne retirée du planning est figée' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER driver_plan_items_guard BEFORE UPDATE ON driver_plan_items FOR EACH ROW EXECUTE FUNCTION guard_plan_item();
CREATE TRIGGER driver_plan_items_no_delete BEFORE DELETE ON driver_plan_items FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Positions GPS : journal en écriture seule.
CREATE TABLE driver_locations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id   uuid NOT NULL REFERENCES companies(id),
  driver_id    uuid NOT NULL,
  lat          double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng          double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy     real,
  speed        real,
  recorded_at  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, driver_id) REFERENCES drivers (company_id, id)
);
CREATE INDEX driver_locations_idx ON driver_locations (company_id, driver_id, recorded_at DESC);
CREATE TRIGGER driver_locations_immutable BEFORE UPDATE OR DELETE ON driver_locations FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- RLS + droits du rôle applicatif
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['driver_plan_items','driver_locations'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id = app_company_id()) WITH CHECK (company_id = app_company_id())', t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE ON driver_plan_items TO wassel_app;
GRANT SELECT, INSERT ON driver_locations TO wassel_app;
