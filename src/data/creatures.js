/**
 * Island Adventure - Creature Stats, AI Behaviors & Name Aliases
 */

const CREATURE_BEHAVIORS = {
    // --- PASSIVE ---
    fox:     { label: 'Cáo', ai: 'passive', detectRadius: 115, fleeRadius: 165, leashRadius: 240, speed: 82, hp: 25,  dmg: 0,  attackRange: 0,  attackCooldown: 1.0 },
    rabbit:  { label: 'Thỏ', ai: 'passive', detectRadius: 120, fleeRadius: 170, leashRadius: 240, speed: 88, hp: 15,  dmg: 0,  attackRange: 0,  attackCooldown: 1.0 },
    crab:    { label: 'Cua', ai: 'passive', detectRadius: 95,  fleeRadius: 140, leashRadius: 200, speed: 58, hp: 20,  dmg: 0,  attackRange: 0,  attackCooldown: 1.0 },
    
    // --- NEUTRAL ---
    buffalo: { label: 'Trâu', ai: 'neutral', detectRadius: 110, chaseRadius: 210, leashRadius: 280, speed: 62, hp: 85, dmg: 18, attackRange: 28, attackCooldown: 1.15, hitDelayMultiplier: 0.4 },
    boar:    { label: 'Lợn rừng', ai: 'neutral', detectRadius: 115, chaseRadius: 215, leashRadius: 285, speed: 74, hp: 65, dmg: 15, attackRange: 26, attackCooldown: 1.0, hitDelayMultiplier: 0.3 },

    // --- HOSTILE ---
    slime:   { label: 'Slime', ai: 'hostile', detectRadius: 150, chaseRadius: 235, leashRadius: 320, speed: 52, hp: 40, dmg: 10, attackRange: 24, attackCooldown: 2.0, hitDelayMultiplier: 0.98 },
    goblin:  { label: 'Goblin', ai: 'hostile', detectRadius: 165, chaseRadius: 255, leashRadius: 340, speed: 76, hp: 55, dmg: 14, attackRange: 30, attackCooldown: 2.0, hitDelayMultiplier: 0.42 },
    
    // --- BOSS ---
    boss_goblin: { label: 'Chieftain', ai: 'hostile', detectRadius: 250, chaseRadius: 400, leashRadius: 600, speed: 80, hp: 650, dmg: 32, attackRange: 45, attackCooldown: 1.5, hitDelayMultiplier: 0.4 }
};

const CREATURE_ALIASES = {
    'cáo': 'fox', 'thỏ': 'rabbit', 'cua': 'crab', 'nai': 'deer', 'chim': 'bird',
    'gà': 'chicken', 'cừu': 'sheep', 'lợn': 'pig', 'heo': 'pig',
    'bò sữa': 'cow', 'bò': 'cow', 'gà tây': 'turkey',
    'trâu': 'buffalo', 'lợn rừng': 'boar', 'heo rừng': 'boar'
};

window.CREATURE_BEHAVIORS = CREATURE_BEHAVIORS;
window.CREATURE_ALIASES = CREATURE_ALIASES;
