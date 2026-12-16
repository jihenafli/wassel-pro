import { matchShipmentsToPlaces, normalizeText } from './zone'

const ship = (id: string, address: string, delegation = '', governorate = 'Sousse') => ({ id, address, delegation, governorate })

describe('matchShipmentsToPlaces', () => {
  const list = [ship('1', 'sousse sahloule'), ship('2', 'Rue des orangers, Sahloul 3'), ship('3', 'Cité Sahloul', 'Sousse Riadh'), ship('4', 'avenue Habib Bourguiba', 'Sousse Médina'), ship('5', 'Route de Monastir', 'Monastir', 'Monastir')]

  it('trouve les 3 colis de Sahloul malgré les variantes d’écriture (sahloul / sahloule)', () => {
    const m = matchShipmentsToPlaces(['Sahloul', 'Sousse', 'Sousse Governorate'], list)
    expect(m?.place).toBe('Sahloul'); expect(m?.shipmentIds.sort()).toEqual(['1', '2', '3'])
  })
  it('retombe sur le lieu plus large si le quartier ne correspond à rien', () => {
    const m = matchShipmentsToPlaces(['Quartier inconnu', 'Sousse'], list)
    expect(m?.place).toBe('Sousse'); expect(m?.shipmentIds).toEqual(['1', '2', '3', '4'])
  })
  it('ne renvoie rien si aucun colis n’est dans la zone', () => {
    expect(matchShipmentsToPlaces(['Tozeur'], list)).toBeNull()
    expect(matchShipmentsToPlaces([], list)).toBeNull()
  })
  it('ignore les noms trop courts (évite les faux positifs)', () => {
    expect(matchShipmentsToPlaces(['Ain'], [ship('9', 'Ain Draham')])).toBeNull()
  })
  it('normalise accents et casse', () => { expect(normalizeText('Sousse Médina')).toBe('sousse medina') })
})
