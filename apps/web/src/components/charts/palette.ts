/**
 * Categorical palette for the dark surface, validated with the six-check palette validator
 * (lightness band, chroma floor, CVD separation, normal-vision floor, contrast vs #0c0c0e).
 * Adjacent CVD separation is in the 6-8 band, so every multi-series chart also ships a legend
 * with values (secondary encoding). Assign in this order; never cycle.
 */
export const SERIES: readonly [string, string, string, string, string, string] = ['#d0435e', '#00a888', '#d28e05', '#338ced', '#e76624', '#9887ef'];
export const AXIS = { stroke: 'rgba(255,255,255,0.06)', tick: { fill: '#71717a', fontSize: 11 } };
