import type { Client } from 'pg'
import { PERMISSIONS, ROLE_KEYS, ROLE_PERMISSIONS } from '@wassel/shared'

const GOVERNORATES: Record<string, string[]> = {
  Tunis: ['Tunis Médina', 'Bab Bhar', 'Bab Souika', 'El Menzah', 'El Omrane', 'Le Bardo', 'Carthage', 'La Marsa', 'Sidi Bou Said', 'La Goulette', 'Le Kram', 'Sidi Hassine'],
  Ariana: ['Ariana Ville', 'Ettadhamen', 'Mnihla', 'Raoued', 'Soukra', 'Kalâat el-Andalous', 'Sidi Thabet'],
  'Ben Arous': ['Ben Arous', 'Mégrine', 'Radès', 'Ezzahra', 'Hammam Lif', 'Hammam Chott', 'Mohamedia', 'Fouchana', 'Mornag', 'Bou Mhel'],
  Manouba: ['Manouba', 'Den Den', 'Douar Hicher', 'Oued Ellil', 'Mornaguia', 'Borj El Amri', 'Jedaida', 'Tebourba'],
  Nabeul: ['Nabeul', 'Hammamet', 'Dar Chaabane', 'Béni Khiar', 'Korba', 'Menzel Temime', 'Kélibia', 'Grombalia', 'Soliman', 'Takelsa'],
  Zaghouan: ['Zaghouan', 'Zriba', 'Bir Mcherga', 'Fahs', 'Nadhour', 'Saouaf', 'El Fahs'],
  Bizerte: ['Bizerte Nord', 'Bizerte Sud', 'Menzel Bourguiba', 'Mateur', 'Ras Jebel', 'Sejnane', 'Ghar El Melh', 'Zarzouna'],
  Béja: ['Béja Nord', 'Béja Sud', 'Testour', 'Nefza', 'Téboursouk', 'Medjez el-Bab', 'Goubellat'],
  Jendouba: ['Jendouba', 'Tabarka', 'Aïn Draham', 'Fernana', 'Ghardimaou', 'Bou Salem'],
  Kef: ['Le Kef', 'Dahmani', 'Tajerouine', 'Sakiet Sidi Youssef', 'Nebeur'],
  Siliana: ['Siliana Nord', 'Siliana Sud', 'Makthar', 'Bou Arada', 'Gaâfour'],
  Sousse: ['Sousse Médina', 'Sousse Jawhara', 'Sousse Riadh', 'Hammam Sousse', 'Akouda', 'Kalâa Kebira', 'Msaken', 'Enfidha', 'Kantaoui'],
  Monastir: ['Monastir', 'Ksar Hellal', 'Moknine', 'Jemmal', 'Téboulba', 'Sahline', 'Bembla', 'Ksibet el-Médiouni'],
  Mahdia: ['Mahdia', 'Ksour Essef', 'Chebba', 'El Jem', 'Bou Merdes', 'Sidi Alouane'],
  Sfax: ['Sfax Ville', 'Sfax Ouest', 'Sfax Sud', 'Sakiet Ezzit', 'Sakiet Eddaïer', 'Thyna', 'Agareb', 'Jebeniana', 'El Hencha'],
  Kairouan: ['Kairouan Nord', 'Kairouan Sud', 'Haffouz', 'Oueslatia', 'Bou Hajla', 'Chebika'],
  Kasserine: ['Kasserine Nord', 'Kasserine Sud', 'Sbeitla', 'Fériana', 'Thala', 'Foussana'],
  'Sidi Bouzid': ['Sidi Bouzid Ouest', 'Sidi Bouzid Est', 'Regueb', 'Meknassy', 'Menzel Bouzaiane'],
  Gabès: ['Gabès Ville', 'Gabès Sud', 'Mareth', 'El Hamma', 'Métouia', 'Matmata'],
  Médenine: ['Médenine Nord', 'Médenine Sud', 'Djerba Houmt Souk', 'Djerba Midoun', 'Zarzis', 'Ben Gardane'],
  Tataouine: ['Tataouine Nord', 'Tataouine Sud', 'Ghomrassen', 'Remada', 'Smâr'],
  Gafsa: ['Gafsa Nord', 'Gafsa Sud', 'Métlaoui', 'Redeyef', 'El Guettar', 'Mdhilla'],
  Tozeur: ['Tozeur', 'Nefta', 'Degache', 'Tameghza'],
  Kébili: ['Kébili Nord', 'Kébili Sud', 'Douz', 'Souk Lahad', 'Faouar'],
}

/** Données communes à toutes les sociétés. Idempotent : peut être rejoué à chaque migration. */
export async function applyReferenceData(client: Client) {
  for (const key of PERMISSIONS) {
    await client.query('INSERT INTO permissions (key) VALUES ($1) ON CONFLICT (key) DO NOTHING', [key])
  }
  // Les sociétés déjà créées reçoivent les nouvelles permissions de leurs rôles (ajout seulement, jamais de retrait).
  for (const role of ROLE_KEYS) {
    await client.query(
      `INSERT INTO role_permissions (company_id, role_id, permission_id)
       SELECT r.company_id, r.id, p.id FROM roles r JOIN permissions p ON p.key = ANY($2::text[])
        WHERE r.key = $1
       ON CONFLICT (role_id, permission_id) DO NOTHING`,
      [role, ROLE_PERMISSIONS[role]],
    )
  }
  let code = 0
  for (const [name, delegations] of Object.entries(GOVERNORATES)) {
    code += 1
    const { rows } = await client.query(
      `INSERT INTO governorates (name, code) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET code = EXCLUDED.code RETURNING id`,
      [name, String(code).padStart(2, '0')],
    )
    for (const d of delegations) {
      await client.query('INSERT INTO delegations (governorate_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [rows[0].id, d])
    }
  }
}
