export interface LinearColor {
  red: number;
  green: number;
  blue: number;
}

const HEX_COLOR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

const OKLCH_COLOR = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/i;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function linearOfChannel(channel: number): number {
  if (channel <= 0.04045) {
    return channel / 12.92;
  }

  return ((channel + 0.055) / 1.055) ** 2.4;
}

function parseHex(match: RegExpMatchArray): LinearColor {
  const [, red, green, blue] = match.map((part) => Number.parseInt(part, 16) / 255);

  return {
    red: linearOfChannel(red),
    green: linearOfChannel(green),
    blue: linearOfChannel(blue),
  };
}

function parseOklch(match: RegExpMatchArray): LinearColor {
  const lightness = Number(match[1]);
  const chroma = Number(match[2]);
  const hue = (Number(match[3]) * Math.PI) / 180;
  const axisA = chroma * Math.cos(hue);
  const axisB = chroma * Math.sin(hue);

  const long = (lightness + 0.3963377774 * axisA + 0.2158037573 * axisB) ** 3;
  const medium = (lightness - 0.1055613458 * axisA - 0.0638541728 * axisB) ** 3;
  const short = (lightness - 0.0894841775 * axisA - 1.291485548 * axisB) ** 3;

  return {
    red: clamp(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    green: clamp(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    blue: clamp(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  };
}

export function parseColor(text: string): LinearColor | undefined {
  const trimmed = text.trim();
  const hex = trimmed.match(HEX_COLOR);

  if (hex !== null) {
    return parseHex(hex);
  }

  const oklch = trimmed.match(OKLCH_COLOR);

  if (oklch !== null) {
    return parseOklch(oklch);
  }

  return undefined;
}

function luminanceOf(color: LinearColor): number {
  return 0.2126 * color.red + 0.7152 * color.green + 0.0722 * color.blue;
}

export function contrastRatio(first: LinearColor, second: LinearColor): number {
  const firstLuminance = luminanceOf(first);
  const secondLuminance = luminanceOf(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}
