/**
 * Règles COD centralisées — ne JAMAIS dupliquer cette logique ailleurs.
 * Tous les montants sont des entiers en millimes (1 DT = 1000 millimes).
 */

export type FeePayer = 'SENDER' | 'RECIPIENT'

export interface CODInput {
  codAmount: number
  deliveryFee: number
  feePayer: FeePayer
}

export interface CODResult {
  /** Montant encaissé par le livreur. */
  amountCollected: number
  codAmount: number
  deliveryFee: number
  /** Part conservée par la société de livraison (frais). */
  companyKept: number
  /** Net à reverser à la boutique. */
  netDueClient: number
}

function assertMillimes(name: string, value: number) {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} doit être un entier de millimes positif ou nul (reçu : ${value})`)
  }
}

/**
 * - RECIPIENT : encaissé = COD + frais ; net boutique = COD.
 * - SENDER    : encaissé = COD ; net boutique = COD − frais.
 * Exemple : produit 100 DT, frais 8 DT payés par le destinataire → encaissé 108 DT, net boutique 100 DT.
 */
export function calculateCOD({ codAmount, deliveryFee, feePayer }: CODInput): CODResult {
  assertMillimes('codAmount', codAmount)
  assertMillimes('deliveryFee', deliveryFee)

  if (feePayer === 'RECIPIENT') {
    return { amountCollected: codAmount + deliveryFee, codAmount, deliveryFee, companyKept: deliveryFee, netDueClient: codAmount }
  }
  // SENDER : les frais sont prélevés sur le COD. Un colis sans COD ne peut pas les financer.
  if (deliveryFee > codAmount) {
    return { amountCollected: codAmount, codAmount, deliveryFee, companyKept: codAmount, netDueClient: 0 }
  }
  return { amountCollected: codAmount, codAmount, deliveryFee, companyKept: deliveryFee, netDueClient: codAmount - deliveryFee }
}
