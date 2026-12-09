export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type HttpErrorCtor = new (message: string, statusCode: number) => Error;

export function assertUuid(
  value: string,
  label: string,
  ErrorType: HttpErrorCtor,
): string {
  const trimmed = value.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new ErrorType(`${label} must be a valid UUID`, 400);
  }
  return trimmed;
}
