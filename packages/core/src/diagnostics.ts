export interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export const error = (code: string, message: string): Diagnostic => ({ severity: 'error', code, message });
export const warning = (code: string, message: string): Diagnostic => ({ severity: 'warning', code, message });

export function unique(diagnostics: Diagnostic[]): Diagnostic[] {
  return [...new Map(diagnostics.map((d) => [`${d.severity} ${d.message}`, d])).values()];
}
