/** Workflow des colis — source unique utilisée par l'API et le frontend. */

export const SHIPMENT_STATUSES = [
  'CREATED',
  'PICKED_UP',
  'AT_WAREHOUSE',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNED',
  'CANCELLED',
] as const

export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number]

/** Table des transitions autorisées. Toute autre transition est refusée par le backend. */
export const STATUS_TRANSITIONS: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  CREATED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['AT_WAREHOUSE', 'OUT_FOR_DELIVERY', 'RETURNED', 'CANCELLED'],
  AT_WAREHOUSE: ['OUT_FOR_DELIVERY', 'RETURNED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['AT_WAREHOUSE', 'OUT_FOR_DELIVERY', 'RETURNED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
}

export function canTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
  return STATUS_TRANSITIONS[from]?.includes(to) ?? false
}

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  CREATED: 'Créé',
  PICKED_UP: 'Récupéré',
  AT_WAREHOUSE: 'Au dépôt',
  OUT_FOR_DELIVERY: 'En livraison',
  DELIVERED: 'Livré',
  DELIVERY_FAILED: 'Échec de livraison',
  RETURNED: 'Retourné',
  CANCELLED: 'Annulé',
}

export const FAILURE_REASONS = [
  { key: 'CLIENT_ABSENT', label: 'Client absent' },
  { key: 'PHONE_UNREACHABLE', label: 'Téléphone injoignable' },
  { key: 'REFUSED', label: 'Refus du colis' },
  { key: 'WRONG_ADDRESS', label: 'Adresse incorrecte' },
  { key: 'POSTPONED', label: 'Reporté' },
  { key: 'OTHER', label: 'Autre motif' },
] as const

export type FailureReason = (typeof FAILURE_REASONS)[number]['key']
