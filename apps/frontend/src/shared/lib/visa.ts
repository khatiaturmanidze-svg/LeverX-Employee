import type { CreateVisaInput } from '@/types/type';

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function validateVisaInput(visa: CreateVisaInput) {
  const errors: Partial<Record<keyof CreateVisaInput, string>> = {};
  if (!visa.issuing_country.trim()) errors.issuing_country = 'Required';
  if (!visa.type.trim()) errors.type = 'Required';
  const validStart = isCalendarDate(visa.start_date);
  const validEnd = isCalendarDate(visa.end_date);
  if (!validStart) errors.start_date = 'Enter a valid YYYY-MM-DD date';
  if (!validEnd) errors.end_date = 'Enter a valid YYYY-MM-DD date';
  if (validStart && validEnd && visa.end_date < visa.start_date) {
    errors.end_date = 'End date must be on or after start date';
  }
  return errors;
}

export function validateVisaInputs(
  visas: CreateVisaInput[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  visas.forEach((visa, index) => {
    for (const [name, error] of Object.entries(validateVisaInput(visa))) {
      const field = name === 'issuing_country' ? 'country' : name;
      errors[`visa_${index}_${field}`] = error;
    }
  });
  return errors;
}

export function toVisaInput(visa: CreateVisaInput): CreateVisaInput {
  return {
    issuing_country: visa.issuing_country.trim(),
    type: visa.type.trim(),
    start_date: visa.start_date,
    end_date: visa.end_date,
  };
}
