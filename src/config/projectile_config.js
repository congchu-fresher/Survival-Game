/**
 * Island Adventure - Throwing & Bow Shooting Physics Configuration
 * All projectile, aiming, gravity, elevation, and damage parameters are centralized here.
 */

const PROJECTILE_CONFIG = {
    aiming: {
        minDragPx: 10,             // Minimum drag distance (screen px) to count as intentional launch
        maxDragPx: 140,            // Screen px drag distance for 100% power
        powerSmoothRate: 14.0,     // Smooth power interpolation speed
        bowDrawRate: 1.15,         // Bow tension accumulation speed (full draw ~0.87s)
        recoveryDuration: 0.22     // Post-release recovery animation duration (seconds)
    },

    elevation: {
        pixelsPerZ: 16,            // Matches TILE_SIZE (16px per Z-tier)
        releaseHeight: 11,         // Projectile launch height above player's ground tier (px)
        lowObstacleHeight: 12,     // Rocks, chests, low obstacles
        tallObstacleHeight: 30,    // Trees, pillars
        cliffWallStep: 5           // Terrain jump > 5px above projectile counts as cliff wall impact
    },

    projectiles: {
        stone: {
            id: 'stone',
            label: 'Ném Đá',
            mass: 2.6,
            gravity: 340,
            minPower: 0.12,
            minSpeed: 85,
            maxSpeed: 215,
            minVz: 78,
            maxVz: 158,
            maxFlightTime: 2.2,
            maxDistance: 240,
            hitRadius: 7,
            baseDamage: 4,             // Intentionally low stone damage
            velocityDamageBonus: 4,    // Scales with impact speed (4..8 dmg total)
            impactForce: 90,
            penetration: 0,
            bounces: 1,
            bounceDamping: 0.42,
            bounceHorizontalDamping: 0.55,
            dropOnLand: true,          // Landed stone stays on ground to be picked up
            consumesItem: true,
            cooldown: 0.55
        },
        arrow: {
            id: 'arrow',
            label: 'Bắn Cung',
            mass: 0.45,
            gravity: 160,
            minPower: 0.20,            // Minimum bow draw threshold
            minSpeed: 175,
            maxSpeed: 395,
            minVz: 42,
            maxVz: 108,
            maxFlightTime: 2.6,
            maxDistance: 430,
            hitRadius: 8,
            baseDamage: 14,
            velocityDamageBonus: 14,   // 14..28 dmg depending on draw power
            impactForce: 135,
            penetration: 1,            // High-power shots can pierce 1 target
            penetrationPowerMin: 0.82,
            bounces: 0,
            bounceDamping: 0,
            bounceHorizontalDamping: 0,
            dropOnLand: false,
            consumesItem: false,
            durabilityCost: 1,
            cooldown: 0.60
        }
    },

    preview: {
        maxSteps: 44,
        stepDt: 0.04,
        dotInterval: 2
    },

    throwingSkill: {
        skillKey: 'throwing',
        maxLevel: 8,
        // Cumulative XP thresholds for Levels 1..8
        levelXpThresholds: [0, 35, 90, 175, 290, 440, 630, 860],
        stageNames: [
            'Tập Sự',      // Lv 1 - Beginner
            'Sơ Cấp',      // Lv 2 - Novice
            'Học Việc',    // Lv 3 - Learner
            'Trung Cấp',   // Lv 4 - Intermediate
            'Thành Thạo',  // Lv 5 - Skilled
            'Cao Cấp',     // Lv 6 - Advanced
            'Chuyên Gia',  // Lv 7 - Expert
            'Bậc Thầy'     // Lv 8 - Master
        ],
        accuracy: {
            initialAccuracy: 0.28,        // Level 1 accuracy (0..1)
            maxAccuracy: 0.96,            // Level 8 accuracy (0..1)
            curveExponent: 0.85,          // Smooth progression curve
            maxAngleDeviationRad: 0.34,   // ~19.5° max deviation at 0 accuracy
            maxVelocityVariation: 0.28,   // ±28% speed variation at 0 accuracy
            maxVzVariation: 0.22,         // ±22% vertical arc variation at 0 accuracy
            minRandomVariation: 0.03      // Subtle natural variation floor at max level
        },
        xp: {
            baseThrowXp: 1.4,
            minEffectiveDistPx: 32,
            distanceXpMult: 0.022,        // Up to ~4.4 bonus XP for 200px throw
            maxDistanceXp: 4.5,
            hitMonsterXp: 9.0,
            hitObstacleXp: 1.8,
            longRangeThresholdPx: 95,
            longRangeHitBonus: 6.5,
            accuracyBonusMax: 4.5,
            accuracyRadiusPx: 26,
            varietyBonusXp: 1.4,
            diminishingWindowSec: 12.0,
            diminishingDecay: 0.60,       // Repetitive ground-only throws decay rapidly
            diminishingMinMult: 0.10
        }
    }
};

window.PROJECTILE_CONFIG = PROJECTILE_CONFIG;
