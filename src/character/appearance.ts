import { AgentProfile } from '../core/types';
import { VoxelAppearance, HairstyleType, AccessoryType } from './types';

// Natural diverse skin tones (hex)
export const SKIN_TONES = [
  0xfde2c8, // Light peach
  0xfad2b1, // Fair warm
  0xe8b896, // Warm beige
  0xd99b70, // Honey tan
  0xbb7846, // Rich bronze
  0x8d5524, // Warm chestnut
  0x5c3818, // Deep espresso
  0xc68642  // Golden amber
];

// Natural and stylish hair colors (hex)
export const HAIR_COLORS = [
  0x171717, // Jet black
  0x2b1e16, // Dark espresso brown
  0x4a2c1b, // Rich chestnut brown
  0x6e3b21, // Auburn copper
  0x9c6d3d, // Warm caramel brown
  0xdfba76, // Golden blonde
  0xd1d5db, // Modern platinum / silver
  0x1e293b  // Midnight navy black
];

// Department accent colors matching organizational palette
export const DEPARTMENT_ACCENTS: Record<string, number> = {
  'executive': 0xfbbf24,              // Gold / Amber
  'security operations': 0xef4444,    // Ruby Red / Tactical
  'engineering & automation': 0x38bdf8,// Cyan / Electric Blue
  'engineering': 0x38bdf8,
  'research & threat intelligence': 0xc084fc, // Amethyst Purple
  'research & strategy': 0xc084fc,
  'quality assurance & reporting': 0x4ade80, // Emerald Green
  'quality & testing': 0x4ade80,
  'hr & recruitment': 0xf43f5e,       // Coral Rose
  'it & operations': 0x06b6d4,        // Ocean Cyan
  'product & design': 0xf59e0b        // Warm Orange
};

export const CASUAL_TOPS = [
  0x1e293b, // Slate navy
  0x334155, // Charcoal
  0x0284c7, // Tropical sky blue
  0x059669, // Island emerald
  0xd97706, // Sunset amber
  0x475569, // Muted slate
  0xf8fafc, // Crisp resort white
  0x7c3aed  // Tech violet
];

export const TROUSER_COLORS = [
  0x1e293b, // Dark navy slacks
  0x0f172a, // Deep slate trousers
  0x334155, // Charcoal pants
  0x475569, // Casual slate
  0x64748b, // Light slate chinos
  0xd4d4d8, // Sand chinos
  0x18181b  // Dark obsidian jeans
];

export const SHOE_COLORS = [
  0x0f172a, // Obsidian sneakers
  0x451a03, // Leather loafers
  0xf8fafc, // White beach sneakers
  0x78350f, // Caramel leather
  0x1e293b  // Dark runners
];

/**
 * Deterministic integer hash for a string key.
 * Guarantees identical appearance across reloads and scene restarts.
 */
function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Generates or derives a deterministic voxel appearance configuration
 * based strictly on the employee ID, role level, department, and personality.
 * Appearance changes never alter employee permissions, skills, or tasks.
 */
export function generateEmployeeAppearance(agent: Partial<AgentProfile>): VoxelAppearance {
  const id = agent.id || 'employee-unknown';
  const deptKey = (agent.department || '').toLowerCase().trim();
  const level = agent.level || 'WORKER';

  // 1. Manager Ava Stone (`mgr-ava`) - Distinctive recognizable executive manager
  if (id === 'mgr-ava') {
    return {
      skinTone: 0xfad2b1,        // Fair warm
      hairColor: 0x4a2c1b,       // Rich chestnut brown
      hairstyle: 'executive_bob',// Sharp professional bob
      eyeColor: 0x0284c7,        // Clear azure
      topColor: 0xf8fafc,        // Crisp white silk shirt
      jacketColor: 0x1e293b,     // Tailored charcoal navy blazer
      trousersColor: 0x1e293b,   // Matching tailored slacks
      shoeColor: 0x0f172a,       // Polished black heels/shoes
      departmentAccent: 0xfbbf24,// Executive gold pin / emblem
      accessory: 'manager_tablet',// Gold executive tablet
      proportions: {
        heightScale: 1.0,
        widthScale: 0.98,
        headScale: 1.0
      }
    };
  }

  // 2. The Boss (`boss-user`, `boss`, `boss-executive`)
  if (id === 'boss-user' || id === 'boss' || id.toLowerCase().includes('boss')) {
    return {
      skinTone: 0xe8b896,        // Warm sun-kissed tan
      hairColor: 0xd1d5db,       // Distinguished silver-slate
      hairstyle: 'panama_hat',   // Tropical resort straw fedora / panama hat
      eyeColor: 0x0f172a,        // Dark
      topColor: 0x0284c7,        // Island blue linen shirt
      jacketColor: 0xf8fafc,     // White resort linen blazer
      trousersColor: 0xd4d4d8,   // Sand linen trousers
      shoeColor: 0x451a03,       // Italian leather loafers
      departmentAccent: 0xf59e0b,// Platinum & gold trim
      accessory: 'sunglasses',   // Designer sunglasses
      proportions: {
        heightScale: 1.04,
        widthScale: 1.05,
        headScale: 1.02
      }
    };
  }

  // 3. Known Office Characters with customized distinct identities
  if (id === 'lead-marcus') {
    // Marcus Vance - QA & Security Ops Lead
    return {
      skinTone: 0xd99b70,
      hairColor: 0x171717,
      hairstyle: 'tech_crop',
      eyeColor: 0x1e293b,
      topColor: 0x1e293b,
      jacketColor: 0x334155,
      trousersColor: 0x0f172a,
      shoeColor: 0x0f172a,
      departmentAccent: 0x4ade80, // QA green
      accessory: 'security_badge',
      proportions: { heightScale: 1.02, widthScale: 1.03, headScale: 1.0 }
    };
  }

  if (id === 'lead-alex') {
    // Alex Mercer - Engineering Lead
    return {
      skinTone: 0xe8b896,
      hairColor: 0x2b1e16,
      hairstyle: 'short_parted',
      eyeColor: 0x0284c7,
      topColor: 0x0284c7, // Engineering sky blue
      jacketColor: 0x1e293b, // Tech hoodie
      trousersColor: 0x1e293b,
      shoeColor: 0xf8fafc,
      departmentAccent: 0x38bdf8,
      accessory: 'headset', // Over-ear headphones
      proportions: { heightScale: 1.0, widthScale: 1.0, headScale: 1.0 }
    };
  }

  if (id === 'lead-elena') {
    // Dr. Elena Rostova - Research & Threat Intel Lead
    return {
      skinTone: 0xfde2c8,
      hairColor: 0x6e3b21, // Auburn
      hairstyle: 'sleek_bun',
      eyeColor: 0x059669,
      topColor: 0xf8fafc,
      jacketColor: 0x581c87, // Deep amethyst research cardigan
      trousersColor: 0x334155,
      shoeColor: 0x0f172a,
      departmentAccent: 0xc084fc,
      accessory: 'glasses', // Research glasses
      proportions: { heightScale: 0.99, widthScale: 0.97, headScale: 1.0 }
    };
  }

  if (id === 'dev-devon') {
    return {
      skinTone: 0xbb7846,
      hairColor: 0x171717,
      hairstyle: 'casual_spiky',
      eyeColor: 0x3b82f6,
      topColor: 0x0f766e,
      trousersColor: 0x18181b,
      shoeColor: 0xf8fafc,
      departmentAccent: 0x38bdf8,
      accessory: 'smartwatch',
      proportions: { heightScale: 1.01, widthScale: 1.0, headScale: 0.99 }
    };
  }

  if (id === 'ops-mira') {
    return {
      skinTone: 0xc68642,
      hairColor: 0x171717,
      hairstyle: 'wavy_shoulder',
      eyeColor: 0x06b6d4,
      topColor: 0x0891b2,
      trousersColor: 0x1e293b,
      shoeColor: 0x0f172a,
      departmentAccent: 0x06b6d4,
      accessory: 'glasses',
      proportions: { heightScale: 0.98, widthScale: 0.97, headScale: 1.0 }
    };
  }

  if (id === 'res-leo') {
    return {
      skinTone: 0x8d5524,
      hairColor: 0x171717,
      hairstyle: 'curly_fade',
      eyeColor: 0x475569,
      topColor: 0x4c1d95,
      trousersColor: 0x475569,
      shoeColor: 0x1e293b,
      departmentAccent: 0xc084fc,
      accessory: 'smartwatch',
      proportions: { heightScale: 1.03, widthScale: 1.01, headScale: 1.0 }
    };
  }

  if (id === 'res-zara') {
    return {
      skinTone: 0xfad2b1,
      hairColor: 0x1e293b,
      hairstyle: 'wavy_shoulder',
      eyeColor: 0x8b5cf6,
      topColor: 0x7c3aed,
      trousersColor: 0xd4d4d8,
      shoeColor: 0xf8fafc,
      departmentAccent: 0xc084fc,
      accessory: 'glasses',
      proportions: { heightScale: 0.98, widthScale: 0.96, headScale: 1.0 }
    };
  }

  if (id === 'qa-chloe') {
    return {
      skinTone: 0xfde2c8,
      hairColor: 0xdfba76, // Golden blonde
      hairstyle: 'short_parted',
      eyeColor: 0x10b981,
      topColor: 0x065f46,
      jacketColor: 0x047857,
      trousersColor: 0x334155,
      shoeColor: 0x1e293b,
      departmentAccent: 0x4ade80,
      accessory: 'lab_clipboard',
      proportions: { heightScale: 0.99, widthScale: 0.97, headScale: 1.0 }
    };
  }

  // 4. Deterministic Procedural Appearance for dynamic hires & arbitrary employees
  const h = hashString(id);
  const skinTone = SKIN_TONES[h % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
  
  const hairstyles: HairstyleType[] = [
    'short_parted',
    'curly_fade',
    'tech_crop',
    'casual_spiky',
    'wavy_shoulder',
    'sleek_bun',
    'buzz'
  ];
  const hairstyle = hairstyles[(h >> 6) % hairstyles.length];

  const eyeColors = [0x1e293b, 0x0284c7, 0x059669, 0x7c3aed, 0x451a03];
  const eyeColor = eyeColors[(h >> 9) % eyeColors.length];

  const topColor = CASUAL_TOPS[(h >> 12) % CASUAL_TOPS.length];
  const hasJacket = ((h >> 15) % 3) === 0 || level === 'TEAM_LEAD' || level === 'MANAGER';
  const jacketColor = hasJacket ? (CASUAL_TOPS[(h >> 17) % CASUAL_TOPS.length]) : undefined;

  const trousersColor = TROUSER_COLORS[(h >> 19) % TROUSER_COLORS.length];
  const shoeColor = SHOE_COLORS[(h >> 21) % SHOE_COLORS.length];

  // Resolve department accent
  let departmentAccent = 0x38bdf8;
  for (const [deptName, color] of Object.entries(DEPARTMENT_ACCENTS)) {
    if (deptKey.includes(deptName)) {
      departmentAccent = color;
      break;
    }
  }

  const accessories: AccessoryType[] = [
    'none',
    'glasses',
    'sunglasses',
    'headset',
    'security_badge',
    'smartwatch'
  ];
  const accessory = accessories[(h >> 23) % accessories.length];

  const heightVar = 0.96 + (((h >> 25) % 9) * 0.01); // 0.96 - 1.04
  const widthVar = 0.96 + (((h >> 27) % 9) * 0.01);

  return {
    skinTone,
    hairColor,
    hairstyle,
    eyeColor,
    topColor,
    jacketColor,
    trousersColor,
    shoeColor,
    departmentAccent,
    accessory,
    proportions: {
      heightScale: Number(heightVar.toFixed(2)),
      widthScale: Number(widthVar.toFixed(2)),
      headScale: 1.0
    }
  };
}

