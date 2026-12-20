/**
 * Island Adventure - Hybrid Temperature Simulation Configuration
 * Centralizes all tunable parameters for biomes, weather, thermal zones,
 * object materials, clothing resistance, and player thermoregulation.
 */

const TEMPERATURE_CONFIG = {
    sim: {
        playerUpdateInterval: 0.22,    // ~4.5 Hz player body temperature update
        objectUpdateInterval: 0.50,    // 2 Hz nearby object thermal simulation
        zoneSyncInterval: 0.60,        // Spatial hash refresh for active chunks
        spatialCellSize: 128,          // World pixels per spatial hash cell
        objectActiveRadius: 240,       // Only simulate world objects within this radius of player
        ambientLerpRate: 0.35,         // Gradual environmental temperature transition speed
        weatherTransitionRate: 0.45    // Gradual weather intensity transition speed
    },

    altitude: {
        baseZ: 1,
        lapseRatePerZ: -2.2,           // -2.2°C per elevation tier above ground (z = 1)
        windBoostPerZ: 0.12            // +12% wind exposure per elevation tier
    },

    biomes: {
        DEEP_OCEAN:    { baseTemp: 17, minTemp: 11, maxTemp: 23, dayVariation: 4,  humidity: 0.90, windExposure: 1.35 },
        SHALLOW_WATER: { baseTemp: 21, minTemp: 15, maxTemp: 27, dayVariation: 5,  humidity: 0.85, windExposure: 1.20 },
        BEACH:         { baseTemp: 27, minTemp: 20, maxTemp: 36, dayVariation: 8,  humidity: 0.62, windExposure: 1.15 },
        PLAINS:        { baseTemp: 24, minTemp: 15, maxTemp: 33, dayVariation: 9,  humidity: 0.50, windExposure: 1.00 },
        FOREST:        { baseTemp: 21, minTemp: 14, maxTemp: 28, dayVariation: 6,  humidity: 0.68, windExposure: 0.65 },
        HIGHLANDS:     { baseTemp: 15, minTemp: 6,  maxTemp: 23, dayVariation: 8,  humidity: 0.48, windExposure: 1.25 },
        MOUNTAIN_PEAK: { baseTemp: 4,  minTemp: -8, maxTemp: 12, dayVariation: 9,  humidity: 0.55, windExposure: 1.55 },
        BOSS_ARENA:    { baseTemp: 26, minTemp: 18, maxTemp: 35, dayVariation: 7,  humidity: 0.45, windExposure: 1.10 }
    },

    weather: {
        sunny: {
            id: 'sunny', label: 'NẮNG',
            tempDelta: 3.5, sunFactor: 1.0, windMult: 0.85, humidityDelta: -0.12, wetRate: -0.05,
            minDuration: 75, maxDuration: 140
        },
        cloudy: {
            id: 'cloudy', label: 'NHIỀU MÂY',
            tempDelta: -1.0, sunFactor: 0.45, windMult: 1.05, humidityDelta: 0.08, wetRate: -0.02,
            minDuration: 50, maxDuration: 95
        },
        fog: {
            id: 'fog', label: 'SƯƠNG MÙ',
            tempDelta: -1.8, sunFactor: 0.35, windMult: 0.65, humidityDelta: 0.28, wetRate: 0.015,
            minDuration: 45, maxDuration: 85
        },
        wind: {
            id: 'wind', label: 'GIÓ LỚN',
            tempDelta: -2.0, sunFactor: 0.75, windMult: 1.90, humidityDelta: -0.05, wetRate: -0.06,
            minDuration: 45, maxDuration: 85
        },
        drizzle: {
            id: 'drizzle', label: 'MƯA PHÙN',
            tempDelta: -2.0, sunFactor: 0.38, windMult: 1.05, humidityDelta: 0.22, wetRate: 0.04,
            minDuration: 40, maxDuration: 75
        },
        rain: {
            id: 'rain', label: 'MƯA',
            tempDelta: -3.5, sunFactor: 0.25, windMult: 1.20, humidityDelta: 0.30, wetRate: 0.09,
            minDuration: 45, maxDuration: 85
        },
        heavy_rain: {
            id: 'heavy_rain', label: 'MƯA LỚN',
            tempDelta: -5.5, sunFactor: 0.12, windMult: 1.65, humidityDelta: 0.42, wetRate: 0.18,
            minDuration: 35, maxDuration: 65
        },
        storm: {
            id: 'storm', label: 'GIÔNG BÃO',
            tempDelta: -6.5, sunFactor: 0.08, windMult: 2.15, humidityDelta: 0.48, wetRate: 0.24,
            minDuration: 30, maxDuration: 60
        },
        hailstorm: {
            id: 'hailstorm', label: 'MƯA ĐÁ',
            tempDelta: -8.0, sunFactor: 0.15, windMult: 1.85, humidityDelta: 0.38, wetRate: 0.14,
            minDuration: 28, maxDuration: 55
        },
        sandstorm: {
            id: 'sandstorm', label: 'BÃO CÁT',
            tempDelta: 4.5, sunFactor: 0.28, windMult: 2.30, humidityDelta: -0.25, wetRate: -0.10,
            minDuration: 30, maxDuration: 55
        },
        snow: {
            id: 'snow', label: 'TUYẾT RƠI',
            tempDelta: -7.5, sunFactor: 0.30, windMult: 1.15, humidityDelta: 0.22, wetRate: 0.05,
            minDuration: 50, maxDuration: 90
        },
        blizzard: {
            id: 'blizzard', label: 'BÃO TUYẾT',
            tempDelta: -13.0, sunFactor: 0.10, windMult: 2.25, humidityDelta: 0.35, wetRate: 0.11,
            minDuration: 35, maxDuration: 60
        },
        acid_rain: {
            id: 'acid_rain', label: 'MƯA AXIT',
            tempDelta: -2.5, sunFactor: 0.20, windMult: 1.35, humidityDelta: 0.34, wetRate: 0.12,
            minDuration: 25, maxDuration: 45
        }
    },

    // Local thermal zone templates by source type
    zones: {
        campfire: { radius: 130, tempDelta: 18.0, intensity: 1.0, falloffPower: 1.5, dryingRate: 0.22 },
        torch:    { radius: 78,  tempDelta: 8.5,  intensity: 0.7, falloffPower: 1.6, dryingRate: 0.10 },
        held_torch: { radius: 48, tempDelta: 6.0, intensity: 0.6, falloffPower: 1.4, dryingRate: 0.08 },
        furnace:  { radius: 145, tempDelta: 24.0, intensity: 1.2, falloffPower: 1.4, dryingRate: 0.28 },
        shelter:  { radius: 56,  tempDelta: 2.5,  intensity: 0.5, falloffPower: 1.2, shelterProtection: 0.75, dryingRate: 0.04 },
        water:    { radius: 36,  tempDelta: -2.8, intensity: 0.4, falloffPower: 1.5, dryingRate: 0 },
        ice:      { radius: 56,  tempDelta: -6.5, intensity: 0.8, falloffPower: 1.4, dryingRate: 0 }
    },

    // Object thermal material definitions
    materials: {
        rock:    { thermalMass: 4.5, heatCapacity: 1.2, conductivity: 0.28, sunAbsorption: 0.72, coolingRate: 0.10, evapCooling: 0.35 },
        metal:   { thermalMass: 2.0, heatCapacity: 0.7, conductivity: 0.85, sunAbsorption: 0.65, coolingRate: 0.32, evapCooling: 0.45 },
        wood:    { thermalMass: 2.4, heatCapacity: 1.0, conductivity: 0.15, sunAbsorption: 0.40, coolingRate: 0.18, evapCooling: 0.50 },
        water:   { thermalMass: 6.0, heatCapacity: 1.8, conductivity: 0.45, sunAbsorption: 0.35, coolingRate: 0.08, evapCooling: 0.70 },
        organic: { thermalMass: 1.5, heatCapacity: 0.9, conductivity: 0.20, sunAbsorption: 0.30, coolingRate: 0.24, evapCooling: 0.55 }
    },

    // Player body temperature regulation & gameplay effects
    player: {
        normalCoreTemp: 37.0,
        minCoreTemp: 29.0,
        maxCoreTemp: 42.5,
        comfortAmbientLow: 18.0,
        comfortAmbientHigh: 28.0,

        // Heat balance model parameters
        metabolicHeatBase: 0.16,       // Natural homeostasis toward 37°C
        activityHeatMove: 0.10,        // Extra heat when walking
        activityHeatAttack: 0.16,      // Extra heat during combat/harvesting
        ambientTransferCoeff: 0.011,   // Rate body temp drifts with ambient delta
        windChillCoeff: 0.045,         // Extra cooling in cold wind
        wetnessCoolingCoeff: 0.28,     // Evaporative cooling when wet
        waterImmersionCooling: 0.45,   // Rapid heat loss when wading in water
        dryRateBase: 0.025,            // Natural drying rate per second

        thresholds: {
            hypothermia: 35.0,
            cold: 36.1,
            hot: 37.9,
            hyperthermia: 39.0
        },

        states: {
            hypothermia: {
                id: 'hypothermia', label: 'HẠ THÂN NHIỆT', color: '#4fc3f7',
                speedMult: 0.78, staminaRegenMult: 0.45, hungerDrainMult: 1.75, hpDrainPerSec: 0.65
            },
            cold: {
                id: 'cold', label: 'LẠNH', color: '#81d4fa',
                speedMult: 0.93, staminaRegenMult: 0.75, hungerDrainMult: 1.30, hpDrainPerSec: 0
            },
            normal: {
                id: 'normal', label: 'ỔN ĐỊNH', color: '#a3e635',
                speedMult: 1.00, staminaRegenMult: 1.00, hungerDrainMult: 1.00, hpDrainPerSec: 0
            },
            hot: {
                id: 'hot', label: 'NÓNG', color: '#ffb74d',
                speedMult: 0.94, staminaRegenMult: 0.75, hungerDrainMult: 1.35, hpDrainPerSec: 0
            },
            hyperthermia: {
                id: 'hyperthermia', label: 'SỐC NHIỆT', color: '#ff5252',
                speedMult: 0.80, staminaRegenMult: 0.45, hungerDrainMult: 1.85, hpDrainPerSec: 0.70
            }
        }
    },

    // Clothing thermal resistance definitions (insulation, heat/wind/water resistance, wetness retention)
    clothing: {
        straw_hat: {
            slot: 'head', material: 'straw',
            insulation: 0.08, heatResistance: 0.48, windResistance: 0.15, waterResistance: 0.20, wetnessRetention: 0.25
        },
        fiber_tunic: {
            slot: 'body', material: 'fiber',
            insulation: 0.28, heatResistance: 0.22, windResistance: 0.25, waterResistance: 0.15, wetnessRetention: 0.45
        },
        rain_cloak: {
            slot: 'body', material: 'oiled_hide',
            insulation: 0.35, heatResistance: 0.10, windResistance: 0.65, waterResistance: 0.78, wetnessRetention: 0.12
        },
        fur_coat: {
            slot: 'body', material: 'fur',
            insulation: 0.72, heatResistance: -0.22, windResistance: 0.70, waterResistance: 0.35, wetnessRetention: 0.60
        }
    }
};

window.TEMPERATURE_CONFIG = TEMPERATURE_CONFIG;
