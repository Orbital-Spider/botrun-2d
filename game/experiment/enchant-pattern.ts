// Final owner-selected family: Ember Drift (+1), Crossed (+2), Flowing Waves (+3).
// Individual gear tiers select the texture, not a global preview toggle.
export const ENCHANT_PATTERN_GLSL = `
float botrunPattern(vec2 p, float t, float original, float layer, float tier) {
  if (tier < 1.5) {
    // Four times the original 11px cell size; varied ember radii and phases.
    vec2 q = (p + vec2(layer * 8.0, t * 10.0)) / 44.0;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    float h2 = fract(sin(dot(id, vec2(269.5, 183.3))) * 43758.5453);
    float radius = mix(0.10, 0.34, h2);
    return 0.67 * (1.0 - smoothstep(radius * 0.30, radius, length(f))) *
      step(0.24, h) * (0.55 + 0.45 * sin(t * 3.0 + h * 6.28));
  }
  if (tier < 2.5) {
    float opposing = pow(0.5 + 0.5 * sin(p.x * 0.14 - p.y * 0.16 + t * 3.8 + layer), 6.0);
    return 0.67 * max(original, opposing);
  }
  float w = sin(p.y * 0.22 + 1.6 * sin(p.x * 0.18 + t * 1.4) - t * 3.2 + layer * 2.2);
  return 0.67 * pow(0.5 + 0.5 * w, 5.0);
}
`;
