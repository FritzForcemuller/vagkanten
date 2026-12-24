export class SourceError extends Error {
  constructor(source, code, message, options = {}) {
    super(message || code, options);
    this.name = 'SourceError';
    this.source = source;
    this.code = code;
  }
}

export class ValidationError extends Error {
  constructor(message, code = 'invalid_request') {
    super(message);
    this.name = 'ValidationError';
    this.code = code;
  }
}
