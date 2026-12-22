export declare const TOO_CLOSE: number;
export declare function apart(
  a: string,
  b: string,
  vision: 'normal' | 'deutan' | 'protan',
): { light: number; dist: number };
export declare function simulate(hex: string, vision: 'normal' | 'deutan' | 'protan'): string;
export declare function simulateSvg(svg: string, vision: 'normal' | 'deutan' | 'protan'): string;
