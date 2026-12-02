export type Theme = "acik" | "koyu";
export const THEME_COOKIE = "tema";
export const themeOf = (value: string | undefined): Theme => (value === "koyu" ? "koyu" : "acik");
