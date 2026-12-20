/**
 * Island Adventure - Weather Effects Visual Configuration (Data-Driven)
 * ---------------------------------------------------------------------
 * Separates atmospheric rendering into 3 clean, natural top-down systems:
 *   A. Cloud Shadow  : Soft world-space shadows cast onto terrain (drawn UNDER trees/rocks/player)
 *   B. Ground Fog    : Localized, radial-feathered drifting fog patches (never a full-screen slab)
 *   C. Cloud Cover   : Subtle global ambient lighting & contrast shift (never a white texture wash)
 * Plus Precipitation (2-phase falling -> ground splash), Wind, and Atmospheric layers.
 */

const WEATHER_WONDERS_BASE = 'assets/weather_wonders/';

const WEATHER_EFFECTS_CONFIG = {
    // Verified PNG Asset Registry (original Weather Wonders PNGs preserved untouched)
    assets: {
        // Sprite / Animation Sheets (Format32bppArgb, alpha transparent)
        hailstorm: {
            path: WEATHER_WONDERS_BASE + 'HailstormLayer.png',
            width: 80, height: 32, hasAlpha: true, type: 'spritesheet',
            frameW: 16, frameH: 16, cols: 5, rows: 2, fps: 14,
            fallFrames: [0, 1], splashFrames: [2, 3, 4], splashFps: 14
        },
        acidRain: {
            path: WEATHER_WONDERS_BASE + 'AcidRainLayer.png',
            width: 64, height: 32, hasAlpha: true, type: 'spritesheet',
            frameW: 16, frameH: 16, cols: 4, rows: 2, fps: 14,
            fallFrames: [0], splashFrames: [1, 2, 3], splashFps: 13
        },
        windBlown: {
            path: WEATHER_WONDERS_BASE + 'WindBlown.png',
            width: 480, height: 32, hasAlpha: true, type: 'spritesheet',
            frameW: 32, frameH: 32, cols: 15, rows: 1, fps: 16
        },
        longWindBlown: {
            path: WEATHER_WONDERS_BASE + 'LongWindBlown.png',
            width: 960, height: 32, hasAlpha: true, type: 'spritesheet',
            frameW: 32, frameH: 32, cols: 30, rows: 1, fps: 18
        },
        smoke: {
            path: WEATHER_WONDERS_BASE + 'Smoke.png',
            width: 144, height: 16, hasAlpha: true, type: 'spritesheet',
            frameW: 16, frameH: 16, cols: 9, rows: 1, fps: 8
        },
        tumbleweed: {
            path: WEATHER_WONDERS_BASE + 'Tumbleweed.png',
            width: 384, height: 48, hasAlpha: true, type: 'spritesheet',
            frameW: 48, frameH: 48, cols: 8, rows: 1, fps: 10
        },

        // Fog Textures (used to build soft radial-feathered Ground Fog patches)
        fogWhiteCoF: {
            path: WEATHER_WONDERS_BASE + 'FogWhiteCoF.png',
            width: 128, height: 128, hasAlpha: true, type: 'fog_patch'
        },
        fogGrayCoF: {
            path: WEATHER_WONDERS_BASE + 'FogGrayCoF.png',
            width: 128, height: 128, hasAlpha: true, type: 'fog_patch'
        },
        fogBlueCoF: {
            path: WEATHER_WONDERS_BASE + 'FogBlueCoF.png',
            width: 128, height: 128, hasAlpha: true, type: 'fog_patch'
        },
        fogGreenCoF: {
            path: WEATHER_WONDERS_BASE + 'FogGreenCoF.png',
            width: 128, height: 128, hasAlpha: true, type: 'fog_patch'
        },

        // Full-screen / Atmospheric Textures
        sandstormLayer: {
            path: WEATHER_WONDERS_BASE + 'SandstormLayer.png',
            width: 1280, height: 720, hasAlpha: true, type: 'scroll'
        },
        redLightRays: {
            path: WEATHER_WONDERS_BASE + 'RedLightRays.png',
            width: 256, height: 128, hasAlpha: true, type: 'overlay'
        },

        // Cloud Mask Source (Format24bppRgb - converted once at load into soft dark ground shadow mask!)
        clouds: {
            path: WEATHER_WONDERS_BASE + 'Clouds.png',
            width: 1024, height: 1024, hasAlpha: false, type: 'cloud_shadow_mask'
        },
        // Secondary Broad Fog Textures (converted into soft feathered patches if referenced)
        fogWhite: {
            path: WEATHER_WONDERS_BASE + 'FogWhite.png',
            width: 1024, height: 1024, hasAlpha: false, type: 'fog_patch'
        },
        fogGray: {
            path: WEATHER_WONDERS_BASE + 'FogGray.png',
            width: 1024, height: 1024, hasAlpha: false, type: 'fog_patch'
        },
        fogBlue: {
            path: WEATHER_WONDERS_BASE + 'FogBlue.png',
            width: 1024, height: 1024, hasAlpha: false, type: 'fog_patch'
        },

        // HUD Icons & Buffs
        icons: {
            path: WEATHER_WONDERS_BASE + 'Icons.png',
            width: 144, height: 8, hasAlpha: false, type: 'icons',
            frameW: 8, frameH: 8, cols: 18, rows: 1
        },
        buffs: {
            path: WEATHER_WONDERS_BASE + 'Buffs.png',
            width: 80, height: 16, hasAlpha: true, type: 'icons',
            frameW: 16, frameH: 16, cols: 5, rows: 1
        }
    },

    // Independent Layer Controls
    layers: {
        cloudShadow:   { enabled: true, opacityScale: 1.0 }, // World-space ground shadows under entities
        cloudCover:    { enabled: true, opacityScale: 1.0 }, // Global ambient light / contrast shift
        groundFog:     { enabled: true, opacityScale: 1.0 }, // Localized feathered fog patches
        atmospheric:   { enabled: true, opacityScale: 1.0 }, // Light rays, smoke wisps, lightning
        precipitation: { enabled: true, opacityScale: 1.0 }, // 2-phase falling -> ground splash drops
        wind:          { enabled: true, opacityScale: 1.0 }, // Animated WindBlown / LongWindBlown gusts
        foreground:    { enabled: true, opacityScale: 1.0 }  // Sandstorm drifting dust veil
    },

    // Performance & Transition Settings
    performance: {
        maxPrecipParticles: 160,
        maxWindParticles: 24,
        maxSmokeParticles: 16,
        maxFogPatches: 26,
        transitionFadeSpeed: 0.70,   // Smooth cross-fade weight per second
        playerClarityRadius: 135     // Soft visibility fade around player
    },

    // Data-driven visual recipes per weather ID
    presets: {
        // CLEAR: Normal bright daylight, no heavy shadows or white texture slabs
        sunny: {
            cloudShadow: null,
            cloudCover: null,
            groundFog: null,
            atmospheric: {
                lightRays: { asset: 'redLightRays', opacity: 0.12, blend: 'screen', dayOnly: true }
            },
            precipitation: null,
            wind: null,
            foreground: null
        },

        // CLOUDY: Gentle drifting ground cloud shadows + mild ambient softening (NO white sheet!)
        cloudy: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.16, worldTileSize: 360,
                speedX: 11, speedY: 4, pulseSpeed: 0.25
            },
            cloudCover: { tint: 'rgba(18, 28, 46, 0.08)' },
            groundFog: null,
            atmospheric: null,
            precipitation: null,
            wind: {
                asset: 'longWindBlown', count: 4, scale: 3.2, opacity: 0.36,
                speedX: 145, speedY: 8
            },
            foreground: null
        },

        // DRIZZLE: Diffused overcast lighting + soft cloud shadows + light 2-phase rain + sparse mist
        drizzle: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.14, worldTileSize: 380,
                speedX: 14, speedY: 5, pulseSpeed: 0.28
            },
            cloudCover: { tint: 'rgba(20, 32, 52, 0.13)' },
            groundFog: {
                asset: 'fogWhiteCoF', count: 8, opacity: 0.14,
                minSize: 130, maxSize: 210, speedX: 10, speedY: 3
            },
            atmospheric: null,
            precipitation: {
                mode: 'rain_drop', asset: 'acidRain', tint: '#b8dcff',
                count: 34, scale: 2.2, speedX: -75, speedY: 310,
                opacity: 0.84, multiRow: true
            },
            wind: null,
            foreground: null
        },

        // RAIN: Overcast cloud cover + moving shadows + medium 2-phase rain + subtle low mist patches
        rain: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.18, worldTileSize: 360,
                speedX: 18, speedY: 7, pulseSpeed: 0.32
            },
            cloudCover: { tint: 'rgba(16, 26, 46, 0.18)' },
            groundFog: {
                asset: 'fogBlueCoF', secondaryAsset: 'fogGrayCoF', count: 10, opacity: 0.15,
                minSize: 140, maxSize: 220, speedX: 14, speedY: 4
            },
            atmospheric: null,
            precipitation: {
                mode: 'rain_drop', asset: 'acidRain', tint: '#a8d4ff',
                count: 70, scale: 2.6, speedX: -115, speedY: 430,
                opacity: 0.95, multiRow: true
            },
            wind: {
                asset: 'windBlown', count: 8, scale: 3.4, opacity: 0.50,
                speedX: 220, speedY: 26
            },
            foreground: null
        },

        // HEAVY RAIN: Darker overcast + thicker rain + wind gusts + localized gray mist
        heavy_rain: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.21, worldTileSize: 340,
                speedX: 24, speedY: 9, pulseSpeed: 0.40
            },
            cloudCover: { tint: 'rgba(12, 20, 38, 0.25)' },
            groundFog: {
                asset: 'fogGrayCoF', count: 12, opacity: 0.18,
                minSize: 140, maxSize: 230, speedX: 20, speedY: 6
            },
            atmospheric: {
                lightningChance: 0.14
            },
            precipitation: {
                mode: 'rain_drop', asset: 'acidRain', tint: '#9acbff',
                count: 112, scale: 3.0, speedX: -165, speedY: 540,
                opacity: 1.0, multiRow: true
            },
            wind: {
                asset: 'windBlown', count: 14, scale: 3.8, opacity: 0.64,
                speedX: 300, speedY: 36
            },
            foreground: null
        },

        // STORM: Deep storm cover + fast dark cloud shadows + intense rain + lightning + wind + mist
        storm: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.24, worldTileSize: 320,
                speedX: 32, speedY: 12, pulseSpeed: 0.50
            },
            cloudCover: { tint: 'rgba(10, 16, 32, 0.32)' },
            groundFog: {
                asset: 'fogGrayCoF', secondaryAsset: 'fogBlueCoF', count: 14, opacity: 0.20,
                minSize: 150, maxSize: 240, speedX: 26, speedY: 8
            },
            atmospheric: {
                lightningChance: 0.36
            },
            precipitation: {
                mode: 'rain_drop', asset: 'acidRain', tint: '#8ec4ff',
                count: 140, scale: 3.3, speedX: -210, speedY: 620,
                opacity: 1.0, multiRow: true
            },
            wind: {
                asset: 'windBlown', count: 16, scale: 4.0, opacity: 0.72,
                speedX: 360, speedY: 42,
                secondaryAsset: 'longWindBlown', secondaryCount: 8
            },
            foreground: null
        },

        // FOG: Soft ambient diffusion + many localized, slow, desynchronized feathered fog patches
        fog: {
            cloudShadow: null,
            cloudCover: { tint: 'rgba(175, 192, 210, 0.09)' },
            groundFog: {
                asset: 'fogWhiteCoF', secondaryAsset: 'fogGrayCoF', count: 24, opacity: 0.34,
                minSize: 140, maxSize: 260, speedX: 9, speedY: 2.5
            },
            atmospheric: null,
            precipitation: null,
            wind: null,
            foreground: null
        },

        // WIND: Crisp brisk cloud shadows + strong WindBlown / LongWindBlown gusts
        wind: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.13, worldTileSize: 350,
                speedX: 34, speedY: 8, pulseSpeed: 0.45
            },
            cloudCover: null,
            groundFog: null,
            atmospheric: null,
            precipitation: null,
            wind: {
                asset: 'longWindBlown', count: 14, scale: 4.0, opacity: 0.76,
                speedX: 340, speedY: 18,
                secondaryAsset: 'windBlown', secondaryCount: 10
            },
            foreground: null
        },

        // SANDSTORM: Warm dusty light + smoke + tumbleweed + drifting SandstormLayer with player clarity
        sandstorm: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.15, worldTileSize: 340,
                speedX: 42, speedY: 10, pulseSpeed: 0.55
            },
            cloudCover: { tint: 'rgba(180, 126, 54, 0.18)' },
            groundFog: null,
            atmospheric: {
                lightRays: { asset: 'redLightRays', opacity: 0.24, blend: 'screen', dayOnly: false },
                smoke: { asset: 'smoke', tint: '#e4b878', count: 12, scale: 3.0, opacity: 0.40, speedX: 210, speedY: -12 }
            },
            precipitation: {
                mode: 'sprite', asset: 'tumbleweed', count: 5, scale: 1.2,
                speedX: 220, speedY: 16, opacity: 0.90, multiRow: false
            },
            wind: {
                asset: 'longWindBlown', count: 14, scale: 3.8, opacity: 0.68,
                speedX: 370, speedY: 22
            },
            foreground: {
                clarityCutout: true,
                scrollLayers: [
                    { asset: 'sandstormLayer', opacity: 0.78, scale: 1.0, speedX: 300, speedY: 12, parallax: 0.45 },
                    { asset: 'sandstormLayer', opacity: 0.55, scale: 1.15, speedX: 220, speedY: -8, parallax: 0.60 }
                ]
            }
        },

        // HAILSTORM: Dark cloud shadows + overcast + 2-phase shattering hailstones + mist
        hailstorm: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.20, worldTileSize: 340,
                speedX: 24, speedY: 10, pulseSpeed: 0.42
            },
            cloudCover: { tint: 'rgba(20, 34, 58, 0.22)' },
            groundFog: {
                asset: 'fogBlueCoF', secondaryAsset: 'fogWhiteCoF', count: 12, opacity: 0.18,
                minSize: 135, maxSize: 220, speedX: 22, speedY: 6
            },
            atmospheric: {
                lightningChance: 0.12
            },
            precipitation: {
                mode: 'rain_drop', asset: 'hailstorm', count: 84, scale: 2.8,
                speedX: -135, speedY: 490, opacity: 1.0, multiRow: true
            },
            wind: {
                asset: 'windBlown', count: 12, scale: 3.6, opacity: 0.60,
                speedX: 270, speedY: 32
            },
            foreground: null
        },

        // SNOW: Cool diffused light + gentle falling flakes + sparse soft snow-mist patches
        snow: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.10, worldTileSize: 380,
                speedX: 10, speedY: 4, pulseSpeed: 0.20
            },
            cloudCover: { tint: 'rgba(190, 214, 240, 0.08)' },
            groundFog: {
                asset: 'fogWhiteCoF', count: 10, opacity: 0.16,
                minSize: 140, maxSize: 230, speedX: 12, speedY: 4
            },
            atmospheric: null,
            precipitation: {
                mode: 'rain_drop', asset: 'hailstorm', tint: '#ffffff',
                count: 64, scale: 1.65, speedX: -42, speedY: 82,
                opacity: 0.92, multiRow: true, swayAmp: 18, noSplash: true
            },
            wind: null,
            foreground: null
        },

        // BLIZZARD: Chilly overcast + fast gusts + dense snow + swirling soft frost-fog patches
        blizzard: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.16, worldTileSize: 330,
                speedX: 32, speedY: 12, pulseSpeed: 0.45
            },
            cloudCover: { tint: 'rgba(180, 210, 242, 0.16)' },
            groundFog: {
                asset: 'fogWhiteCoF', secondaryAsset: 'fogBlueCoF', count: 18, opacity: 0.26,
                minSize: 150, maxSize: 250, speedX: 38, speedY: 10
            },
            atmospheric: null,
            precipitation: {
                mode: 'rain_drop', asset: 'hailstorm', tint: '#f0f9ff',
                count: 118, scale: 2.2, speedX: -230, speedY: 195,
                opacity: 1.0, multiRow: true, swayAmp: 22, noSplash: true
            },
            wind: {
                asset: 'windBlown', count: 16, scale: 4.0, opacity: 0.74,
                speedX: 370, speedY: 38
            },
            foreground: null
        },

        // ACID RAIN: Sickly overcast + 2-phase acid drops + rising smoke + localized green mist
        acid_rain: {
            cloudShadow: {
                asset: 'clouds', opacity: 0.18, worldTileSize: 350,
                speedX: 16, speedY: 6, pulseSpeed: 0.30
            },
            cloudCover: { tint: 'rgba(110, 148, 28, 0.18)' },
            groundFog: {
                asset: 'fogGreenCoF', count: 14, opacity: 0.22,
                minSize: 135, maxSize: 225, speedX: 14, speedY: 4
            },
            atmospheric: {
                smoke: { asset: 'smoke', tint: '#c5f552', count: 14, scale: 2.8, opacity: 0.56, speedX: 28, speedY: -38 }
            },
            precipitation: {
                mode: 'rain_drop', asset: 'acidRain', count: 84, scale: 2.9,
                speedX: -115, speedY: 440, opacity: 1.0, multiRow: true
            },
            wind: null,
            foreground: null
        }
    }
};

window.WEATHER_EFFECTS_CONFIG = WEATHER_EFFECTS_CONFIG;
