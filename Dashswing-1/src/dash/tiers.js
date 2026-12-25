// One config for the four graphics tiers. Everything else reads from here.
export const TIERS = {
  low: {
    name: 'Low', label: 'LOW',
    mode: 'low',
    resolution: '0.72 - 0.88 (adaptive)',
    shadows: 'blob / none',
    ao: 'off',
    reflections: 'none',
    bloom: 'minimal',
    volumetrics: 'off',
    post: 'tone map',
    antialiasing: 'FXAA',
    drawDistance: 'short',
    particles: 'low',
    textures: '1K',
    materials: 'simple'
  },
  medium: {
    name: 'Medium', label: 'MEDIUM',
    mode: 'medium',
    resolution: '0.9',
    shadows: '1 cascade, 1024',
    ao: 'cheap SSAO',
    reflections: 'fake sky',
    bloom: 'on',
    volumetrics: 'off',
    post: '+ color grading',
    antialiasing: 'FXAA',
    drawDistance: 'medium',
    particles: 'medium',
    textures: '2K',
    materials: 'basic PBR'
  },
  high: {
    name: 'High', label: 'HIGH (default)',
    mode: 'auto',
    resolution: '1.0',
    shadows: '3 cascades, 2048',
    ao: 'SSAO',
    reflections: 'probes',
    bloom: 'on',
    volumetrics: 'light shafts',
    post: '+ vignette, grain',
    antialiasing: 'SMAA / MSAA',
    drawDistance: 'long',
    particles: 'high',
    textures: '2K / 4K mix',
    materials: 'full PBR'
  },
  max: {
    name: 'Max', label: 'MAX',
    mode: 'max',
    resolution: '1.0 - 1.25 (sharpened)',
    shadows: '4 cascades, 4096, soft',
    ao: 'GTAO high quality',
    reflections: 'SSR + probes, wet streets',
    bloom: 'high quality',
    volumetrics: 'volumetric fog + neon halos',
    post: '+ depth of field, motion blur, film grade',
    antialiasing: 'TAA / SMAA high',
    drawDistance: 'very long',
    particles: 'very high',
    textures: '4K hero assets',
    materials: 'PBR + clearcoat, emissive'
  }
}
export const TIER_ORDER = ['low', 'medium', 'high', 'max']
export const modeOf = tier => TIERS[tier]?.mode || 'auto'
export const tierOfMode = (mode, tier='high') => mode==='auto' && ['low','medium','max'].includes(tier) ? tier : mode === 'max' ? 'max' : mode === 'medium' ? 'medium' : mode === 'low' ? 'low' : 'high'
