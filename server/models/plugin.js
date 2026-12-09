// Makes every document serialize as { id, ...fields } (no _id / __v / household), matching the frontend types.
module.exports = function jsonPlugin(schema) {
  schema.set('toJSON', {
    virtuals: false,
    transform(doc, ret) {
      ret.id = String(ret._id);
      delete ret._id; delete ret.__v; delete ret.household; delete ret.passwordHash;
      return ret;
    },
  });
};
