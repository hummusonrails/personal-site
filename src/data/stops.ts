// City centers shared by the speaking globe and the Miles Earned workshop.
// The first two stops also set up the workshop's Amsterdam → Denver example.
const cities = {
  Amsterdam: ['Netherlands', 52.37, 4.90],
  Denver: ['Colorado, USA', 39.74, -104.99],
  Athens: ['Greece', 37.98, 23.73],
  Bengaluru: ['India', 12.97, 77.59],
  Prague: ['Czechia', 50.08, 14.44],
  Nairobi: ['Kenya', -1.29, 36.82],
  'San Francisco': ['California, USA', 37.77, -122.42],
  Barcelona: ['Spain', 41.39, 2.17],
  Toronto: ['Canada', 43.65, -79.38],
  Berlin: ['Germany', 52.52, 13.40],
  'Las Vegas': ['Nevada, USA', 36.17, -115.14],
  Cannes: ['France', 43.55, 7.02],
  Minneapolis: ['Minnesota, USA', 44.98, -93.27],
  Houston: ['Texas, USA', 29.76, -95.37],
  'Tel Aviv': ['Israel', 32.08, 34.78],
  Nashville: ['Tennessee, USA', 36.16, -86.78],
  Zadar: ['Croatia', 44.12, 15.23],
  'Kansas City': ['Missouri, USA', 39.10, -94.58],
  Budapest: ['Hungary', 47.50, 19.04],
  'Round Rock': ['Texas, USA', 30.51, -97.68],
  'Punta Cana': ['Dominican Republic', 18.56, -68.37],
  Cincinnati: ['Ohio, USA', 39.10, -84.51],
  Brussels: ['Belgium', 50.85, 4.35],
  Birmingham: ['Alabama, USA', 33.52, -86.80],
  'Wisconsin Dells': ['Wisconsin, USA', 43.63, -89.77],
  Olga: ['Orcas Island, USA', 48.62, -122.84],
} as const;

export type City = keyof typeof cities;
export const cityNames = Object.keys(cities) as [City, ...City[]];
export const stops = cityNames.map(city => {
  const [location, lat, lon] = cities[city];
  return { city, location, lat, lon };
});
