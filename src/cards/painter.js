const { fork } = require('child_process')
const { join } = require('path')

/** A card that nobody waits for. */
const LOST = { page: {}, end: Function.prototype }

/**
 * Draws share cards.
 *
 * @param {object} config - From `resolveCards`.
 * @param {object} [options] - Options.
 * @param {number} [options.timeout] - Milliseconds to wait for a card.
 * @param {number} [options.idle] - Milliseconds without a card after which
 *   its process ends.
 * @param {Function} [options.warn] - Takes a line about a card.
 * @param {Array[]} [options.folders] - The site's folders with pictures.
 * @param {string} [options.baseUrl] - Drupal's address, for the others.
 * @returns {object} `draw({ path, html })`, which gives a PNG of the card in a
 *   page, and `close()`.
 */
const createPainter = (
  config,
  {
    timeout = 30000,
    idle = 60000,
    warn = (line) => console.warn(`[@druxt-contrib/seo] ${line}`),
    folders = [],
    baseUrl,
  } = {}
) => {
  let child
  let sleep
  let count = 0
  const jobs = new Map()

  const close = () => {
    clearTimeout(sleep)
    if (child) child.kill('SIGKILL')
    child = undefined
  }

  const start = () => {
    const started = fork(join(__dirname, 'worker.js'), [], {
      // Not the site's own flags, such as a port to debug on.
      execArgv: [],
      serialization: 'advanced',
    })
    started.on('message', ({ id, error, picture, missing, lost }) => {
      // One that took too long is gone.
      const { page, end } = jobs.get(id) || LOST
      if (error) return end(new Error(error))
      if (missing) {
        warn(
          `The card of ${page.path} has letters that no font has: ${missing}. Add one that has them to druxt.seo.cards.fonts.`
        )
      }
      for (const each of lost) {
        warn(`The card of ${page.path} has no picture from ${each}.`)
      }
      end(undefined, Buffer.from(picture))
    })
    const fail = (error) => {
      if (child === started) child = undefined
      for (const job of jobs.values()) {
        if (job.child === started) job.end(error)
      }
    }
    started.on('error', fail)
    started.on('exit', () =>
      fail(new Error('The process that draws cards ended.'))
    )
    started.send({ config: { ...config, site: { folders, baseUrl } } })
    return started
  }

  /** A site can end while this waits for work, but not while it draws. */
  const rest = () => {
    if (jobs.size || !child) return
    child.unref()
    child.channel.unref()
    sleep = setTimeout(close, idle)
    sleep.unref()
  }

  const draw = (page) =>
    new Promise((resolve, reject) => {
      clearTimeout(sleep)
      child = child || start()
      child.ref()
      child.channel.ref()
      const id = ++count
      const timer = setTimeout(() => {
        // The process of this card alone: another may have taken its place.
        if (child === job.child) child = undefined
        job.child.kill('SIGKILL')
        job.end(new Error(`It took more than ${timeout / 1000} seconds.`))
      }, timeout)
      const job = {
        page,
        child,
        end: (error, picture) => {
          clearTimeout(timer)
          jobs.delete(id)
          if (error) reject(error)
          else resolve(picture)
          rest()
        },
      }
      jobs.set(id, job)
      child.send({ id, html: page.html })
    })

  return { draw, close }
}

module.exports = { createPainter }
