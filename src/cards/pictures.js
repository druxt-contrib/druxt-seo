const { readFile } = require('fs').promises
const { join, relative } = require('path')

const { trimSlashes } = require('../lib/urls')

const LIMIT = 10 * 1024 * 1024

/** What Satori can draw, by how a file of each kind starts. */
const typeOf = (data) => {
  const start = data.toString('latin1', 0, 1024)
  if (start.startsWith('\x89PNG')) return 'image/png'
  if (start.startsWith('\xff\xd8')) return 'image/jpeg'
  if (start.startsWith('GIF8')) return 'image/gif'
  if (/<svg[\s>]/.test(start)) return 'image/svg+xml'
  throw new Error('It is not a PNG, JPEG, GIF or SVG file')
}

/** What is at an address, which can send on to another. */
const download = (url, timeout, redirects = 3) =>
  new Promise((resolve, reject) => {
    const { get } = require(/^https:/i.test(url) ? 'https' : 'http')
    const request = get(url, { timeout }, (response) => {
      const { statusCode, headers } = response
      if (statusCode >= 300 && headers.location && redirects) {
        response.resume()
        // An error in a promise rejects it. Here, it would end the process.
        return resolve(
          Promise.resolve().then(() =>
            download(
              new URL(headers.location, url).href,
              timeout,
              redirects - 1
            )
          )
        )
      }
      const chunks = []
      let length = 0
      response.on('data', (chunk) => {
        chunks.push(chunk)
        length += chunk.length
        if (length > LIMIT) request.destroy(new Error('It is over 10 MB'))
      })
      // A connection that is lost half way has no `end`.
      response.on('aborted', () => reject(new Error('It was aborted')))
      response.on('error', reject)
      response.on('end', () =>
        statusCode === 200
          ? resolve(Buffer.concat(chunks))
          : reject(new Error(`The answer was ${statusCode}`))
      )
    })
    request.on('timeout', () => request.destroy(new Error('It took too long')))
    request.on('error', reject)
  })

/** A file of the site, or nothing where it has none of that name. */
const fromFolders = async (path, folders) => {
  const name = decodeURIComponent(path.split(/[?#]/)[0])
  for (const [prefix, folder] of folders) {
    const file = join(folder, name.slice(prefix.length))
    if (!name.startsWith(prefix) || relative(folder, file).startsWith('..')) {
      continue
    }
    const data = await readFile(file).catch(() => undefined)
    if (data) return data
  }
  return undefined
}

const read = async (src, { folders, baseUrl, timeout = 10000 }) => {
  const own = await fromFolders(src, folders)
  if (own) return own
  if (/^https?:/i.test(src)) return download(src, timeout)
  if (!/^\/(?!\/)/.test(src)) throw new Error('It has no address')
  if (!baseUrl) throw new Error('There is no such file')
  // A server has Drupal's files under its own address.
  return download(trimSlashes(baseUrl) + src, timeout)
}

/**
 * Puts the pictures of a card in it, and takes out those that can't be read.
 * Satori gets its own over the network, which Node 16 can't do.
 *
 * @param {object} element - The card, which this changes.
 * @param {object} site - Where they are.
 * @param {Array[]} site.folders - Folders of the site, each after the start
 *   of the paths that it holds.
 * @param {string} [site.baseUrl] - Drupal's address, for any other path.
 * @param {number} [site.timeout] - Milliseconds to wait for each one.
 * @returns {string[]} A line about each one that could not be read.
 */
const loadPictures = async (element, site) => {
  const { children } = element.props
  if (!Array.isArray(children)) return []
  const lost = []
  const kept = await Promise.all(
    children.map(async (child) => {
      if (!child.props) return child
      const { src } = child.props
      if (child.type !== 'img' || /^data:/.test(src)) {
        lost.push(...(await loadPictures(child, site)))
        return child
      }
      try {
        const data = await read(src || '', site)
        child.props.src = `data:${typeOf(data)};base64,${data.toString('base64')}`
        return child
      } catch (error) {
        lost.push(`${src}: ${error.message}`)
        return undefined
      }
    })
  )
  element.props.children = kept.filter(Boolean)
  return lost
}

module.exports = { loadPictures }
