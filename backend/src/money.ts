const DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const MAX_CENTS = 999_999_999_999_99n;

export function decimalToCents(value: string): bigint {
  const normalized = value.trim();
  if (!DECIMAL_PATTERN.test(normalized)) {
    throw new Error(`Некорректное денежное значение: ${value}`);
  }

  const [integerPart, fractionPart = ''] = normalized.split('.');
  const cents = BigInt(integerPart) * 100n + BigInt((fractionPart + '00').slice(0, 2));

  if (cents < 0n || cents > MAX_CENTS) {
    throw new Error(`Денежное значение выходит за допустимый диапазон: ${value}`);
  }

  return cents;
}

export function centsToDecimal(cents: bigint): string {
  if (cents < 0n) {
    throw new Error('Денежное значение не может быть отрицательным');
  }

  const integerPart = cents / 100n;
  const fractionPart = (cents % 100n).toString().padStart(2, '0');
  return `${integerPart}.${fractionPart}`;
}

export function normalizeDecimal(value: string): string {
  return centsToDecimal(decimalToCents(value));
}
