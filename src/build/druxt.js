const { DruxtClient, getLanguages } = require('druxt')

/**
 * Druxt 0.x as the content is read with it: a new client, without the site's
 * own headers, so nothing that is only for some people can reach a public
 * file.
 */
module.exports = {
  /**
   * @param {object} options - Options.
   * @param {string} options.baseUrl - Drupal's address.
   * @param {string} [options.endpoint] - The path of its JSON:API.
   * @param {object} [options.prefixes] - The URL prefix of each language.
   * @param {number} options.timeout - Milliseconds to wait for each answer.
   * @returns {object} A client.
   */
  connect: ({ baseUrl, endpoint, prefixes, timeout }) =>
    new DruxtClient(baseUrl, {
      ...(endpoint ? { endpoint } : {}),
      ...(prefixes ? { prefixes } : {}),
      axios: { timeout },
    }),

  /** Drupal's languages, with the prefix of each. */
  languages: (druxt, options) => getLanguages(druxt, options),

  /** The data at a path of Drupal. */
  get: async (druxt, path) => (await druxt.axios.get(path)).data,
}
