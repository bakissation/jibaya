export type JibayaErrorCode =
  | 'UNKNOWN_YEAR'
  | 'UNKNOWN_DAY'
  | 'INVALID_INPUT'
  | 'UNKNOWN_CATEGORY';

/**
 * Error thrown by jibaya for unsupported years, categories or invalid inputs. In the salary part a name that is not
 * in its list, or is missing, is `UNKNOWN_CATEGORY` (status, kind of work, scale); any other argument that is
 * missing or malformed is `INVALID_INPUT`.
 */
export class JibayaError extends Error {
  readonly code: JibayaErrorCode;
  constructor(message: string, code: JibayaErrorCode) {
    super(message);
    this.name = 'JibayaError';
    this.code = code;
  }
}
