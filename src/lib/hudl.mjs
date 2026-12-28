export const organization = '21194'
export const hudlHome = 'https://fan.hudl.com/usa/ky/belfry/organization/21194/belfry-high-school'
export const varsity = '162927'
export const girls = { sport: 'Basketball', team: 'Girls Varsity Basketball' }
export const teamHome = hudlHome + '/team/' + varsity + '/girls-varsity-basketball/video?shared=true'
export const imageHosts = ['https://vc.hudl.com', 'https://static.hudl.com', 'https://images.hudl.com']
export const hudlFrame = 'https://www.hudl.com/embed/video/2/' + varsity + '/'
export const clipLink = (id) => '/highlights/' + id
export const embed = (id) => hudlFrame + id
export function seasonFor(date) {
  if (!date) return ''
  const start = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0)
  return start + '-' + String(start + 1).slice(-2)
}
