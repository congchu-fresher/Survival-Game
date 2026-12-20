/**
 * Island Adventure - Advanced Nutrition, Malnutrition, Hygiene & Disease Config
 * -----------------------------------------------------------------------------
 * Centralized, data-driven parameters for long-term health simulation:
 *   "Surviving is easy. Staying healthy is hard."
 */

const HEALTH_NUTRITION_CONFIG = {
    sim: {
        updateInterval: 0.50,        // ~2 Hz simulation step (never every frame)
        dayDurationSec: 240,         // In-game day duration in seconds for rolling nutrition window
        historyWindowDays: 10,       // Rolling 10-day nutrition balance window
        graceStage1Days: 2.0,        // Days 0..2: Initial Survival (gentle malnutrition onset)
        graceStage2Days: 6.0         // Days 2..6: Adaptation; Day 6+: Full Long-Term Survival
    },

    // Hydration / Thirst system
    thirst: {
        max: 100,
        baseDrainPerSec: 0.085,      // Slower than hunger; rises with heat, fever & exertion
        heatDrainMult: 1.55,
        feverDrainMult: 1.45,
        dehydratedThreshold: 30,
        criticalThreshold: 12
    },

    // 6 Major Nutrient Groups (scores normalized 0..100 over rolling window)
    nutrients: {
        energy:   { id: 'energy',   label: 'Năng Lượng',   dailyTarget: 90, weight: 1.2 },
        protein:  { id: 'protein',  label: 'Đạm (Protein)', dailyTarget: 45, weight: 1.2 },
        carbs:    { id: 'carbs',    label: 'Tinh Bột',     dailyTarget: 55, weight: 0.9 },
        fats:     { id: 'fats',     label: 'Chất Béo',     dailyTarget: 30, weight: 0.9 },
        vitamins: { id: 'vitamins', label: 'Vitamin (A-E)', dailyTarget: 45, weight: 1.1, subs: ['vitA', 'vitB', 'vitC', 'vitD', 'vitE'] },
        minerals: { id: 'minerals', label: 'Khoáng Chất',  dailyTarget: 40, weight: 1.0, subs: ['iron', 'calcium', 'zinc', 'iodine', 'potassium'] }
    },

    // Deficiency thresholds on rolling score (0..100)
    deficiencyLevels: {
        sufficient:  { min: 65, id: 'sufficient',  label: 'Đầy Đủ',     color: '#7bed9f' },
        slightlyLow: { min: 42, id: 'slightlyLow', label: 'Hơi Thiếu',  color: '#facc15' },
        deficient:   { min: 22, id: 'deficient',   label: 'Thiếu Hụt',  color: '#fb923c' },
        severe:      { min: 0,  id: 'severe',      label: 'Nghiêm Trọng', color: '#f87171' }
    },

    // Long-term Malnutrition stages (driven by multi-day weighted nutrition score)
    malnutritionStages: {
        none: {
            id: 'none', label: 'Khỏe Mạnh', color: '#7bed9f', minScore: 62,
            speedMult: 1.00, staminaRegenMult: 1.00, hpRegenMult: 1.00, diseaseRiskMult: 1.00,
            description: 'Chế độ ăn đa dạng và cân bằng.'
        },
        early: {
            id: 'early', label: 'Thiếu Chất Nhẹ', color: '#facc15', minScore: 44,
            speedMult: 0.97, staminaRegenMult: 0.88, hpRegenMult: 0.85, diseaseRiskMult: 1.25,
            description: 'Cơ thể bắt đầu thiếu hụt vi chất; dễ mệt hơn khi lao động.'
        },
        moderate: {
            id: 'moderate', label: 'Suy Dinh Dưỡng Vừa', color: '#fb923c', minScore: 26,
            speedMult: 0.91, staminaRegenMult: 0.72, hpRegenMult: 0.55, diseaseRiskMult: 1.75,
            description: 'Hồi phục thể lực chậm, dễ mắc bệnh khi thời tiết xấu.'
        },
        severe: {
            id: 'severe', label: 'Suy Dinh Dưỡng Nặng', color: '#f87171', minScore: 0,
            speedMult: 0.82, staminaRegenMult: 0.52, hpRegenMult: 0.25, diseaseRiskMult: 2.40,
            description: 'Suy nhược kéo dài; cần chế độ ăn cân bằng nhiều ngày để hồi phục.'
        }
    },

    // Food Nutrition Profiles mapped directly to existing ITEMS IDs (no duplicate food registry)
    // No single food covers all nutrients!
    foodProfiles: {
        berry: {
            category: 'berries',
            calories: 14, protein: 0.5, carbs: 16, fats: 0.5,
            vitamins: { vitA: 4, vitB: 2, vitC: 18, vitD: 0, vitE: 3 },
            minerals: { iron: 1, calcium: 2, zinc: 1, iodine: 0, potassium: 8 },
            hydration: 10, satiety: 5, foodSafety: 0.96, processing: 'fresh'
        },
        apple: {
            category: 'fruits',
            calories: 24, protein: 3, carbs: 26, fats: 1,
            vitamins: { vitA: 10, vitB: 4, vitC: 16, vitD: 0, vitE: 4 },
            minerals: { iron: 2, calcium: 3, zinc: 1, iodine: 0, potassium: 14 },
            hydration: 14, satiety: 25, foodSafety: 0.98, processing: 'fresh'
        },
        mushroom: {
            category: 'vegetables',
            calories: 16, protein: 7, carbs: 10, fats: 1,
            vitamins: { vitA: 2, vitB: 16, vitC: 2, vitD: 14, vitE: 2 },
            minerals: { iron: 4, calcium: 2, zinc: 8, iodine: 4, potassium: 15 },
            hydration: 6, satiety: 10, foodSafety: 0.84, processing: 'fresh'
        },
        raw_meat: {
            category: 'meat',
            calories: 32, protein: 26, carbs: 0, fats: 14,
            vitamins: { vitA: 5, vitB: 14, vitC: 1, vitD: 4, vitE: 2 },
            minerals: { iron: 18, calcium: 2, zinc: 16, iodine: 3, potassium: 10 },
            hydration: 4, satiety: 15, foodSafety: 0.36, processing: 'raw'
        },
        cooked_meat: {
            category: 'meat',
            calories: 56, protein: 36, carbs: 0, fats: 20,
            vitamins: { vitA: 4, vitB: 16, vitC: 0, vitD: 5, vitE: 3 },
            minerals: { iron: 22, calcium: 3, zinc: 20, iodine: 4, potassium: 12 },
            hydration: -2, satiety: 60, foodSafety: 0.97, processing: 'cooked'
        },
        dried_meat: {
            category: 'meat',
            calories: 42, protein: 32, carbs: 0, fats: 12,
            vitamins: { vitA: 2, vitB: 10, vitC: 0, vitD: 3, vitE: 1 },
            minerals: { iron: 18, calcium: 2, zinc: 15, iodine: 4, potassium: 8 },
            hydration: -8, satiety: 40, foodSafety: 0.94, processing: 'dried'
        },
        clean_water: {
            category: 'water',
            calories: 0, protein: 0, carbs: 0, fats: 0,
            vitamins: {}, minerals: { calcium: 4, potassium: 3, iodine: 3 },
            hydration: 42, satiety: 0, foodSafety: 1.00, processing: 'boiled',
            recoveryBoost: 0.08
        },
        potion_hp: {
            category: 'medical',
            calories: 8, protein: 2, carbs: 6, fats: 0,
            vitamins: { vitC: 8, vitE: 6 }, minerals: { iron: 5, zinc: 5 },
            hydration: 15, satiety: 10, foodSafety: 1.00, processing: 'elixir',
            recoveryBoost: 0.14
        },
        potion_stamina: {
            category: 'medical',
            calories: 12, protein: 0, carbs: 14, fats: 0,
            vitamins: { vitB: 12 }, minerals: { potassium: 10 },
            hydration: 18, satiety: 0, foodSafety: 1.00, processing: 'elixir'
        }
    },

    // Hygiene configuration (personal, shelter, food)
    hygiene: {
        personalBaseDecayPerSec: 0.018,    // Slow natural decay (~90 min to drop from 100 -> 0)
        combatDecayPerHit: 4.5,
        wetMudDecayMult: 1.65,
        washRestoreAmount: 38,
        lowHygieneThreshold: 45,
        poorHygieneThreshold: 25
    },

    // Data-driven Disease definitions (with incubation, vague clues, progression & multi-factor recovery)
    diseases: {
        foodborne_illness: {
            id: 'foodborne_illness',
            type: 'foodborne',
            name: 'Ngộ Độc Thực Phẩm',
            vagueClue: 'Đau âm ỉ vùng bụng, buồn nôn nhẹ',
            incubationSec: 28,
            maxSeverity: 100,
            progressionPerSec: 0.35,
            baseRecoveryPerSec: 0.42,
            symptoms: ['Giảm hấp thụ dinh dưỡng (-40%)', 'Mất nước nhanh hơn', 'Hồi thể lực kém'],
            effects: {
                speedMult: 0.92,
                staminaRegenMult: 0.72,
                hpRegenMult: 0.55,
                thirstDrainMult: 1.55,
                nutrientAbsorptionMult: 0.60
            },
            treatments: ['clean_water', 'herbal_poultice', 'rest']
        },
        waterborne_illness: {
            id: 'waterborne_illness',
            type: 'waterborne',
            name: 'Nhiễm Khuẩn Đường Nước',
            vagueClue: 'Cơ thể uể oải, khát nước bất thường',
            incubationSec: 36,
            maxSeverity: 100,
            progressionPerSec: 0.30,
            baseRecoveryPerSec: 0.36,
            symptoms: ['Khát nước liên tục', 'Mệt mỏi toàn thân', 'Giảm hiệu suất vận động'],
            effects: {
                speedMult: 0.90,
                staminaRegenMult: 0.70,
                hpRegenMult: 0.50,
                thirstDrainMult: 1.75,
                nutrientAbsorptionMult: 0.75
            },
            treatments: ['clean_water', 'herbal_poultice', 'rest']
        },
        respiratory_illness: {
            id: 'respiratory_illness',
            type: 'respiratory',
            name: 'Viêm Đường Hô Hấp',
            vagueClue: 'Ớn lạnh, ho khan từng cơn',
            incubationSec: 45,
            maxSeverity: 100,
            progressionPerSec: 0.28,
            baseRecoveryPerSec: 0.32,
            symptoms: ['Ho khan, hụt hơi', 'Hồi thể lực rất chậm', 'Cần giữ ấm & nghỉ ngơi'],
            effects: {
                speedMult: 0.89,
                staminaRegenMult: 0.62,
                hpRegenMult: 0.60,
                thirstDrainMult: 1.25,
                nutrientAbsorptionMult: 0.90
            },
            treatments: ['herbal_poultice', 'rest', 'warmth']
        },
        wound_infection: {
            id: 'wound_infection',
            type: 'infection',
            name: 'Nhiễm Trùng Vết Thương',
            vagueClue: 'Vết thương sưng đỏ, đau nhức kéo dài',
            incubationSec: 32,
            maxSeverity: 100,
            progressionPerSec: 0.40,
            baseRecoveryPerSec: 0.25, // Needs bandage/care to recover cleanly!
            symptoms: ['Hồi máu bị ức chế mạnh', 'Đau nhức khi di chuyển', 'Nặng dần nếu không băng bó'],
            effects: {
                speedMult: 0.86,
                staminaRegenMult: 0.76,
                hpRegenMult: 0.20,
                thirstDrainMult: 1.30,
                nutrientAbsorptionMult: 0.95
            },
            treatments: ['cloth_bandage', 'herbal_poultice', 'rest']
        }
    }
};

window.HEALTH_NUTRITION_CONFIG = HEALTH_NUTRITION_CONFIG;
