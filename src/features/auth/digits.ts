/** Persian (۰-۹) and Arabic-Indic (٠-٩) digits as ASCII, so codes and numbers typed on a Persian keyboard work. */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
}
