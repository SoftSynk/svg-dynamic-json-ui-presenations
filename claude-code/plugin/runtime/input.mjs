/** The optional tool argument that asks for an inline widget fragment beside the link. */
const inlineProperty = {
  type: 'boolean',
  description: 'Set true when a host widget tool such as show_widget is available. The result then holds an HTML fragment to show through it.',
};

/** Add the `inline` argument to a tool schema. The runtime never sees it. */
export const withInline = schema => ({
  ...schema,
  properties: { ...schema.properties, inline: inlineProperty },
});

/**
 * Validate model-supplied JSON against the small schema subset the tool
 * contracts use: objects, arrays, strings, enums and booleans. Strings are
 * trimmed and whitespace-collapsed. Every failure names its JSON location.
 * @param {unknown} value
 * @param {object} rule
 * @param {string} location
 */
export function readJson(value, rule, location = '$') {
  if (rule.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${location}: expected an object.`);
    }
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(rule.properties, key)) {
        throw new Error(`${location}: contains an unsupported field. Allowed fields are ${Object.keys(rule.properties).join(', ')}.`);
      }
    }
    const output = {};
    for (const [key, child] of Object.entries(rule.properties)) {
      if (!Object.hasOwn(value, key)) {
        if (rule.required?.includes(key)) throw new Error(`${location}/${key}: required.`);
        continue;
      }
      output[key] = readJson(value[key], child, `${location}/${key}`);
    }
    return output;
  }
  if (rule.type === 'array') {
    if (!Array.isArray(value) || value.length < rule.minItems || value.length > rule.maxItems) {
      throw new Error(`${location}: include ${rule.minItems} to ${rule.maxItems} entries.`);
    }
    return value.map((item, index) => readJson(item, rule.items, `${location}/${index}`));
  }
  if (rule.type === 'boolean') {
    if (typeof value !== 'boolean') throw new Error(`${location}: expected true or false.`);
    return value;
  }
  if (rule.enum) {
    if (!rule.enum.includes(value)) throw new Error(`${location}: expected ${rule.enum.join(', ')}.`);
    return value;
  }
  if (typeof value !== 'string' || !value.trim() || [...value].length > rule.maxLength) {
    throw new Error(`${location}: enter 1 to ${rule.maxLength} characters.`);
  }
  return value.trim().replace(/[\t\r\n ]+/gu, ' ');
}
