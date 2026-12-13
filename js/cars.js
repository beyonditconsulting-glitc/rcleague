// RC League car roster: 7 flagship-style models for each of 4 brands.
// Stats are 1-10 arcade ratings tuned for gameplay balance, not real-world specs.
// Model names reference real RC lineups as homage/flavor; this is an unofficial fan project,
// not affiliated with or endorsed by Arrma, Losi, Kyosho or Traxxas.

export const BRANDS = {
  RCL: { name: 'RC League', accent: '#d0021b', trim: '#1846ff' },
  ARRMA: { name: 'Arrma', accent: '#ff3b1f', trim: '#161616' },
  LOSI: { name: 'Losi', accent: '#c8102e', trim: '#101010' },
  KYOSHO: { name: 'Kyosho', accent: '#0057b8', trim: '#f4f4f4' },
  TRAXXAS: { name: 'Traxxas', accent: '#0a3d91', trim: '#f5821f' },
  RCL: { name: 'RC League', accent: '#d0021b', trim: '#1846ff' },
};

// chassisType drives which procedural body shape carModel.js builds:
// 'proPulse' | 'monsterTruck' | 'buggy' | 'truggy' | 'shortCourse' | 'stadiumTruck' | 'rockCrawler' | 'drag' | 'van'
export const CARS = [
  // ---------------- RC LEAGUE (house car) ----------------
  // Wide-body 1/10 buggy/coupe hybrid built for car soccer: team-split candy
  // livery, twin rocket thrusters, carbon wing, whip antenna and a roof crown.
  { id: 'rcl-pro-pulse-13', brand: 'RCL', model: 'Pro-Pulse 13', chassisType: 'proPulse',
    color: '#1846ff', scale: 1.15,
    stats: { topSpeed: 8, acceleration: 8, handling: 8, boost: 9, armor: 7 } },

  // ---------------- ARRMA ----------------
  { id: 'arrma-kraton-8s', brand: 'ARRMA', model: 'Kraton 8S', chassisType: 'monsterTruck',
    color: '#1a1a1a', scale: 1.25,
    stats: { topSpeed: 9, acceleration: 6, handling: 5, boost: 7, armor: 10 } },
  { id: 'arrma-kraton-6s', brand: 'ARRMA', model: 'Kraton 6S', chassisType: 'monsterTruck',
    color: '#2b2b2b', scale: 1.15,
    stats: { topSpeed: 8, acceleration: 7, handling: 6, boost: 7, armor: 9 } },
  { id: 'arrma-talion-6s', brand: 'ARRMA', model: 'Talion 6S', chassisType: 'truggy',
    color: '#d1121f', scale: 1.0,
    stats: { topSpeed: 8, acceleration: 7, handling: 7, boost: 7, armor: 7 } },
  { id: 'arrma-notorious-6s', brand: 'ARRMA', model: 'Notorious 6S', chassisType: 'stadiumTruck',
    color: '#ffb400', scale: 0.95,
    stats: { topSpeed: 7, acceleration: 8, handling: 8, boost: 8, armor: 6 } },
  { id: 'arrma-outcast-8s', brand: 'ARRMA', model: 'Outcast 8S', chassisType: 'stadiumTruck',
    color: '#3fa9f5', scale: 1.0,
    stats: { topSpeed: 8, acceleration: 7, handling: 7, boost: 8, armor: 7 } },
  { id: 'arrma-typhon-6s', brand: 'ARRMA', model: 'Typhon 6S', chassisType: 'buggy',
    color: '#39d353', scale: 0.85,
    stats: { topSpeed: 9, acceleration: 8, handling: 9, boost: 6, armor: 5 } },
  { id: 'arrma-senton-6s', brand: 'ARRMA', model: 'Senton 6S', chassisType: 'shortCourse',
    color: '#777777', scale: 0.9,
    stats: { topSpeed: 7, acceleration: 7, handling: 7, boost: 6, armor: 6 } },

  // ---------------- LOSI ----------------
  { id: 'losi-5ive-t-20', brand: 'LOSI', model: '5IVE-T 2.0', chassisType: 'shortCourse',
    color: '#c8102e', scale: 1.2,
    stats: { topSpeed: 8, acceleration: 6, handling: 6, boost: 7, armor: 9 } },
  { id: 'losi-super-baja-rey-2', brand: 'LOSI', model: 'Super Baja Rey 2.0', chassisType: 'stadiumTruck',
    color: '#ff6a00', scale: 1.1,
    stats: { topSpeed: 8, acceleration: 7, handling: 6, boost: 7, armor: 8 } },
  { id: 'losi-super-rock-rey', brand: 'LOSI', model: 'Super Rock Rey', chassisType: 'rockCrawler',
    color: '#7a7a7a', scale: 1.05,
    stats: { topSpeed: 6, acceleration: 6, handling: 8, boost: 5, armor: 8 } },
  { id: 'losi-22s-drag', brand: 'LOSI', model: '22S No-Prep Drag', chassisType: 'drag',
    color: '#111111', scale: 0.8,
    stats: { topSpeed: 10, acceleration: 10, handling: 4, boost: 9, armor: 3 } },
  { id: 'losi-night-crawler-se', brand: 'LOSI', model: 'Night Crawler SE', chassisType: 'rockCrawler',
    color: '#2e2e2e', scale: 0.9,
    stats: { topSpeed: 3, acceleration: 4, handling: 9, boost: 3, armor: 7 } },
  { id: 'losi-lasernut-u4', brand: 'LOSI', model: 'Lasernut U4', chassisType: 'buggy',
    color: '#e3e3e3', scale: 0.9,
    stats: { topSpeed: 7, acceleration: 8, handling: 8, boost: 8, armor: 5 } },
  { id: 'losi-tenacity-db-pro', brand: 'LOSI', model: 'Tenacity DB Pro', chassisType: 'buggy',
    color: '#c8102e', scale: 0.9,
    stats: { topSpeed: 8, acceleration: 7, handling: 7, boost: 6, armor: 6 } },

  // ---------------- KYOSHO ----------------
  { id: 'kyosho-inferno-mp10', brand: 'KYOSHO', model: 'Inferno MP10', chassisType: 'buggy',
    color: '#0057b8', scale: 0.85,
    stats: { topSpeed: 8, acceleration: 8, handling: 9, boost: 6, armor: 5 } },
  { id: 'kyosho-inferno-mp9-tki', brand: 'KYOSHO', model: 'Inferno MP9 TKI', chassisType: 'buggy',
    color: '#f4f4f4', scale: 0.85,
    stats: { topSpeed: 8, acceleration: 7, handling: 8, boost: 6, armor: 5 } },
  { id: 'kyosho-mad-force-kruiser-2', brand: 'KYOSHO', model: 'MAD Force Kruiser 2.0', chassisType: 'monsterTruck',
    color: '#e30613', scale: 1.2,
    stats: { topSpeed: 7, acceleration: 6, handling: 5, boost: 7, armor: 9 } },
  { id: 'kyosho-mad-van-ve', brand: 'KYOSHO', model: 'Mad Van VE', chassisType: 'van',
    color: '#ffcc00', scale: 1.1,
    stats: { topSpeed: 6, acceleration: 6, handling: 5, boost: 6, armor: 8 } },
  { id: 'kyosho-ultima-rb7', brand: 'KYOSHO', model: 'Ultima RB7', chassisType: 'buggy',
    color: '#111111', scale: 0.85,
    stats: { topSpeed: 8, acceleration: 8, handling: 8, boost: 6, armor: 5 } },
  { id: 'kyosho-lazer-zx66', brand: 'KYOSHO', model: 'Lazer ZX6.6', chassisType: 'truggy',
    color: '#0057b8', scale: 1.0,
    stats: { topSpeed: 8, acceleration: 7, handling: 7, boost: 7, armor: 7 } },
  { id: 'kyosho-foxx-ve-2', brand: 'KYOSHO', model: 'FO-XX VE 2.0', chassisType: 'monsterTruck',
    color: '#00a99d', scale: 1.15,
    stats: { topSpeed: 7, acceleration: 6, handling: 6, boost: 7, armor: 8 } },

  // ---------------- TRAXXAS ----------------
  { id: 'traxxas-xmaxx-8s', brand: 'TRAXXAS', model: 'X-Maxx 8S', chassisType: 'monsterTruck',
    color: '#0a3d91', scale: 1.3,
    stats: { topSpeed: 9, acceleration: 7, handling: 5, boost: 8, armor: 10 } },
  { id: 'traxxas-maxx-4s', brand: 'TRAXXAS', model: 'Maxx 4S', chassisType: 'monsterTruck',
    color: '#f5821f', scale: 1.15,
    stats: { topSpeed: 8, acceleration: 7, handling: 6, boost: 7, armor: 9 } },
  { id: 'traxxas-sledge', brand: 'TRAXXAS', model: 'Sledge', chassisType: 'monsterTruck',
    color: '#1a1a1a', scale: 1.2,
    stats: { topSpeed: 8, acceleration: 6, handling: 5, boost: 8, armor: 9 } },
  { id: 'traxxas-slash-4x4', brand: 'TRAXXAS', model: 'Slash 4X4', chassisType: 'shortCourse',
    color: '#f5821f', scale: 0.95,
    stats: { topSpeed: 7, acceleration: 8, handling: 8, boost: 6, armor: 6 } },
  { id: 'traxxas-rustler-4x4', brand: 'TRAXXAS', model: 'Rustler 4X4', chassisType: 'stadiumTruck',
    color: '#0a3d91', scale: 0.95,
    stats: { topSpeed: 8, acceleration: 8, handling: 7, boost: 6, armor: 6 } },
  { id: 'traxxas-erevo-2', brand: 'TRAXXAS', model: 'E-Revo 2.0', chassisType: 'monsterTruck',
    color: '#6a0dad', scale: 1.2,
    stats: { topSpeed: 8, acceleration: 7, handling: 6, boost: 8, armor: 9 } },
  { id: 'traxxas-stampede-4x4', brand: 'TRAXXAS', model: 'Stampede 4X4', chassisType: 'monsterTruck',
    color: '#d1121f', scale: 1.1,
    stats: { topSpeed: 7, acceleration: 7, handling: 6, boost: 7, armor: 8 } },
  // ---------------- RC LEAGUE (house car) ----------------
  // Wide-body 1/10 buggy/coupe hybrid built for car soccer: team-split candy
  // livery, twin rocket thrusters, carbon wing, whip antenna and a roof crown.
  { id: 'rcl-pro-pulse-13', brand: 'RCL', model: 'Pro-Pulse 13', chassisType: 'proPulse',
    color: '#1846ff', scale: 1.15,
    stats: { topSpeed: 8, acceleration: 7, handling: 6, boost: 8, armor: 8 } },
];

export function getCar(id) {
  return CARS.find(c => c.id === id) || CARS[0];
}

export function carsByBrand(brandKey) {
  return CARS.filter(c => c.brand === brandKey);
}
