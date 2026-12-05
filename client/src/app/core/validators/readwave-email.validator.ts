import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const READWAVE_EMAIL_REGEX = /^[^\s@]+@readwave\.com$/i;

export function readwaveEmailValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (!value) return null;
    return READWAVE_EMAIL_REGEX.test(value) ? null : { readwaveEmail: true };
  };
}
