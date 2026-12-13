/** Resolve a selection only by its canonical V2 row ID. */
export function resolveV2ServiceCategoryById(categories, id) {
  if (typeof id !== 'string' || !id) return null;
  return categories.find((category) => category.id === id) || null;
}
