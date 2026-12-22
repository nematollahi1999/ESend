/** `customer.firstName`: letters, digits and underscores, joined by dots. */
const FIELD_NAME = /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/;

export function assertFieldName(name: unknown): string {
  if (typeof name !== 'string' || !FIELD_NAME.test(name)) {
    throw new Error(`"${String(name)}" is not a valid field name.`);
  }
  return name;
}

export function assertLoopVariable(name: unknown): string {
  if (typeof name !== 'string' || !/^[A-Za-z_]\w*$/.test(name)) {
    throw new Error(`"${String(name)}" is not a valid loop variable name.`);
  }
  return name;
}
