/** Keep leading zeroes and a phone's optional + while normalizing localized digits for Laravel. */
export function merchantDigits(value: string): string {
  return value.trim()
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
}
