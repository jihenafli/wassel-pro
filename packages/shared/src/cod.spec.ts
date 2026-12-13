import { calculateCOD } from './cod'
import { canTransition } from './status'
import { parseDTToMillimes } from './money'

describe('calculateCOD', () => {
  it('RECIPIENT : encaissé = COD + frais, net boutique = COD (exemple du cahier des charges)', () => {
    const r = calculateCOD({ codAmount: 100_000, deliveryFee: 8_000, feePayer: 'RECIPIENT' })
    expect(r.amountCollected).toBe(108_000)
    expect(r.companyKept).toBe(8_000)
    expect(r.netDueClient).toBe(100_000)
  })
  it('SENDER : encaissé = COD, net boutique = COD − frais', () => {
    const r = calculateCOD({ codAmount: 100_000, deliveryFee: 8_000, feePayer: 'SENDER' })
    expect(r.amountCollected).toBe(100_000)
    expect(r.netDueClient).toBe(92_000)
  })
  it('ne produit jamais de net négatif', () => {
    expect(calculateCOD({ codAmount: 0, deliveryFee: 8_000, feePayer: 'SENDER' }).netDueClient).toBe(0)
  })
  it('refuse les montants non entiers ou négatifs', () => {
    expect(() => calculateCOD({ codAmount: 10.5, deliveryFee: 0, feePayer: 'SENDER' })).toThrow(RangeError)
    expect(() => calculateCOD({ codAmount: -1, deliveryFee: 0, feePayer: 'SENDER' })).toThrow(RangeError)
  })
})

describe('workflow', () => {
  it('autorise CREATED → PICKED_UP et refuse CREATED → DELIVERED', () => {
    expect(canTransition('CREATED', 'PICKED_UP')).toBe(true)
    expect(canTransition('CREATED', 'DELIVERED')).toBe(false)
    expect(canTransition('DELIVERED', 'RETURNED')).toBe(false)
  })
})

describe('parseDTToMillimes', () => {
  it('convertit les saisies usuelles', () => {
    expect(parseDTToMillimes('12,5')).toBe(12_500)
    expect(parseDTToMillimes('100')).toBe(100_000)
    expect(parseDTToMillimes('abc')).toBeNull()
  })
})
