// TODO(backend): MongoDB generates real ids (ObjectId). Remove this helper once the API owns id creation.
export const uid = (prefix: string): string => `${prefix}-${Math.random().toString(36).slice(2, 9)}`
