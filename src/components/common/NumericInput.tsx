import React from 'react';

export function sanitizeNumericString(
  raw: string,
  options?: { allowNegative?: boolean; allowDecimal?: boolean }
): string {
  const allowNegative = options?.allowNegative ?? false;
  const allowDecimal = options?.allowDecimal ?? true;

  let result = '';
  let hasDot = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (ch === '.' && allowDecimal && !hasDot) {
      hasDot = true;
      result += '.';
    } else if (ch === '-' && allowNegative && result.length === 0) {
      result += '-';
    }
  }

  return result;
}

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'value'> {
  value: string;
  onValueChange: (value: string) => void;
  allowNegative?: boolean;
  allowDecimal?: boolean;
}

const ALLOWED_CONTROL_KEYS = new Set([
  'Backspace',
  'Delete',
  'Tab',
  'Enter',
  'Escape',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
]);

/**
 * Strict numeric-only text input for factory parameters (RPM, °C, Bar, Kg, mm, etc.).
 * - Prevents accidental alphabetic/symbol typing directly on keydown
 * - Sanitizes pasted text cleanly
 * - Avoids browser <input type="number"> scroll-wheel accidents and spinner clutter
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onValueChange,
  allowNegative = false,
  allowDecimal = true,
  onKeyDown,
  onPaste,
  inputMode = 'decimal',
  autoComplete = 'off',
  ...rest
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Allow parent keyboard navigation (e.g., Enter/ArrowDown in parameter matrices)
    if (onKeyDown) {
      onKeyDown(e);
      if (e.defaultPrevented) return;
    }

    // Allow shortcuts (Ctrl/Cmd + A, C, V, X, Z, Y)
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (ALLOWED_CONTROL_KEYS.has(e.key)) return;

    // Allow digits 0-9
    if (e.key >= '0' && e.key <= '9') return;

    const input = e.currentTarget;
    const selStart = input.selectionStart ?? value.length;
    const selEnd = input.selectionEnd ?? value.length;
    const selectedText = value.slice(selStart, selEnd);

    // Allow a single decimal point
    if (e.key === '.' && allowDecimal) {
      if (!value.includes('.') || selectedText.includes('.')) {
        return;
      }
    }

    // Allow a single leading minus sign when negative readings are allowed
    if (e.key === '-' && allowNegative) {
      if (selStart === 0 && (!value.includes('-') || selectedText.includes('-'))) {
        return;
      }
    }

    // Block all letters and invalid symbols
    e.preventDefault();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = sanitizeNumericString(e.target.value, { allowNegative, allowDecimal });
    onValueChange(cleaned);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (onPaste) onPaste(e);
    if (e.defaultPrevented) return;
    const pasted = e.clipboardData.getData('text');
    const input = e.currentTarget;
    const selStart = input.selectionStart ?? value.length;
    const selEnd = input.selectionEnd ?? value.length;
    const merged = value.slice(0, selStart) + pasted + value.slice(selEnd);
    const cleaned = sanitizeNumericString(merged, { allowNegative, allowDecimal });
    e.preventDefault();
    onValueChange(cleaned);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={inputMode}
      autoComplete={autoComplete}
      value={value}
      onKeyDown={handleKeyDown}
      onChange={handleChange}
      onPaste={handlePaste}
    />
  );
};
