#!/usr/bin/env node
/**
 * capture-ui — screenshot one UI component from a running web page, for design handoffs.
 *
 * Zero dependencies: Node 22+ (global WebSocket) and an installed Chrome/Chromium, driven over CDP.
 *
 *   node capture-ui.mjs <url> [steps...] --shot <locator> --out <file.png> [shot options]
 *   node capture-ui.mjs <url> [steps...] --probe <locator>
 *   node capture-ui.mjs --plan <plan.json>
 *
 * Steps run in the order given, so a state can be reached before capturing it:
 *   --goto <url>          load a URL (or the same one again, to reload after seeding storage)
 *   --click <locator>     real mouse click at the element's centre (pointer events fire)
 *   --hover <locator>     move the mouse over the element; a --shot right after keeps the hover
 *                         (otherwise the mouse is parked in a corner before each shot)
 *   --type <text>         insert text into the focused element
 *   --press <key>         Enter | Escape | Tab | ArrowDown | ArrowUp | Space
 *   --wait <locator|ms>   wait for an element to appear, or a fixed number of milliseconds
 *   --eval <js>           run an expression in the page (awaited if it returns a promise)
 *   --shot <locator>      capture the element; takes the shot options that follow it
 *   --probe <locator>     print the element's ancestor chain, to choose what to capture
 *
 * Shot options (apply to the --shot before them):
 *   --out <file>          PNG path (required)
 *   --padding <auto|px>   space around the element; auto = the element's own box-shadow reach
 *   --background <transparent|white|page>
 *                         transparent (default) and white hide everything except the element;
 *                         page keeps the surrounding UI in the crop
 *
 * Locators chain with ' >> ', each part narrowing the previous result:
 *   css=<selector>        (a bare selector without a prefix is CSS)
 *   text=<substring>      the smallest visible element whose text contains the substring
 *   role=<role>           [role=...] or the implicit role (button, dialog, link, heading)
 *   closest=<selector>    the nearest ancestor (or self) matching the selector
 *   up=<n>                n parents up
 *   nth=<n>               the n-th match (0-based) of the part before it
 *   e.g. 'role=dialog'   'text=The dbt repository exceeds >> closest=.rounded-lg'
 *
 * Global options:
 *   --scale <n>           device pixel ratio, default 2
 *   --viewport <WxH>      default 1440x900
 *   --cdp <url>           attach to a running browser (http://127.0.0.1:9222 or a ws:// URL)
 *                         and use its current tab, instead of launching Chrome
 *   --timeout <ms>        how long a locator waits to appear, default 10000
 *
 * A plan file is { "url", "scale"?, "viewport"?, "steps": [ { "click": "..." }, { "shot": "...",
 * "out": "...", "padding"?: ..., "background"?: ... }, ... ] }. Relative "out" paths resolve
 * against the plan file's folder.
 *
 * Prints one JSON line per shot or probe.
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const STEP_FLAGS = new Set(['goto', 'click', 'hover', 'type', 'press', 'wait', 'eval', 'shot', 'probe'])
const SHOT_FLAGS = new Set(['out', 'padding', 'background'])

function fail(message) {
    process.stderr.write(`capture-ui: ${message}\n`)
    process.exit(1)
}

function parseArgs(argv) {
    const config = { scale: 2, viewport: '1440x900', timeout: 10000, steps: [] }
    let planPath
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]
        if (!arg.startsWith('--')) {
            if (config.url) fail(`unexpected argument: ${arg}`)
            config.url = arg
            continue
        }
        const flag = arg.slice(2)
        const value = argv[++i]
        if (value === undefined) fail(`--${flag} needs a value`)
        if (STEP_FLAGS.has(flag)) config.steps.push({ [flag]: value })
        else if (SHOT_FLAGS.has(flag)) {
            const last = config.steps.at(-1)
            if (!last?.shot) fail(`--${flag} must follow a --shot`)
            last[flag] = value
        }
        else if (flag === 'plan') planPath = value
        else if (['scale', 'viewport', 'cdp', 'timeout'].includes(flag)) config[flag] = value
        else fail(`unknown option --${flag}`)
    }
    if (planPath) {
        const plan = JSON.parse(readFileSync(planPath, 'utf8'))
        const base = dirname(resolve(planPath))
        for (const step of plan.steps ?? []) if (step.out) step.out = resolve(base, step.out)
        Object.assign(config, plan, { steps: [...(plan.steps ?? []), ...config.steps] })
    }
    if (!config.url && !config.cdp) fail('give a URL (or --cdp to use the current tab)')
    if (!config.steps.some(s => s.shot || s.probe)) fail('nothing to do: add --shot or --probe')
    for (const step of config.steps) if (step.shot && !step.out) fail(`--shot ${step.shot} has no --out`)
    config.scale = Number(config.scale)
    config.timeout = Number(config.timeout)
    const [w, h] = String(config.viewport).split('x').map(Number)
    if (!w || !h) fail(`bad --viewport ${config.viewport}`)
    config.viewport = { width: w, height: h }
    return config
}

function findChrome() {
    const candidates = [
        process.env.CHROME_PATH,
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
        '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
    ]
    const found = candidates.find(p => p && existsSync(p))
    if (!found) fail('no Chrome found; set CHROME_PATH')
    return found
}

async function launchChrome() {
    const profile = mkdtempSync(join(tmpdir(), 'capture-ui-'))
    const child = spawn(findChrome(), [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
        '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
        '--disable-gpu', '--disable-extensions', '--mute-audio', 'about:blank',
    ], { stdio: 'ignore' })
    const portFile = join(profile, 'DevToolsActivePort')
    for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100)
    if (!existsSync(portFile)) {
        child.kill()
        fail('Chrome did not start (in a sandboxed shell, run this outside the sandbox)')
    }
    const port = readFileSync(portFile, 'utf8').split('\n')[0]
    const close = () => {
        child.kill()
        try { rmSync(profile, { recursive: true, force: true }) } catch {}
    }
    return { http: `http://127.0.0.1:${port}`, close }
}

async function pageSocketUrl(endpoint, url) {
    if (endpoint.startsWith('ws')) return endpoint
    if (url) {
        const res = await fetch(`${endpoint}/json/new?${encodeURI(url)}`, { method: 'PUT' })
        return (await res.json()).webSocketDebuggerUrl
    }
    const pages = (await (await fetch(`${endpoint}/json/list`)).json()).filter(t => t.type === 'page')
    if (!pages.length) fail('the browser has no open tab')
    return pages[0].webSocketDebuggerUrl
}

function connect(wsUrl) {
    return new Promise((resolveConn, reject) => {
        const ws = new WebSocket(wsUrl)
        let nextId = 0
        const pending = new Map()
        const listeners = new Set()
        ws.onmessage = (event) => {
            const msg = JSON.parse(event.data)
            if (msg.id && pending.has(msg.id)) {
                const { ok, err } = pending.get(msg.id)
                pending.delete(msg.id)
                msg.error ? err(new Error(`${msg.error.message} ${msg.error.data ?? ''}`)) : ok(msg.result)
            }
            else for (const fn of listeners) fn(msg)
        }
        ws.onerror = () => reject(new Error(`cannot connect to ${wsUrl}`))
        ws.onopen = () => resolveConn({
            send: (method, params = {}) => new Promise((ok, err) => {
                const id = ++nextId
                pending.set(id, { ok, err })
                ws.send(JSON.stringify({ id, method, params }))
            }),
            on: fn => listeners.add(fn),
            close: () => ws.close(),
        })
    })
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

/** In-page helpers, installed once per document. */
const PAGE_HELPERS = String.raw`(() => {
  if (window.__captureUi) return
  const visible = el => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const implicitRole = el => el.getAttribute('role') || ({
    BUTTON: 'button', A: el.hasAttribute('href') ? 'link' : '', DIALOG: 'dialog', H1: 'heading',
    H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading', LI: 'listitem',
    UL: 'list', OL: 'list', NAV: 'navigation', INPUT: 'textbox', TEXTAREA: 'textbox',
  })[el.tagName] || ''
  const textMatches = (roots, text) => {
    const needle = text.toLowerCase()
    const hits = []
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (!el.textContent.toLowerCase().includes(needle) || !visible(el)) continue
        const child = [...el.children].some(c => c.textContent.toLowerCase().includes(needle) && visible(c))
        if (!child) hits.push(el)
      }
    }
    return [...new Set(hits)]
  }
  const resolveLocator = (locator) => {
    let set = [document.documentElement]
    for (const raw of locator.split(' >> ')) {
      const part = raw.trim()
      const m = part.match(/^(css|text|role|closest|up|nth)=(.*)$/s)
      const [kind, arg] = m ? [m[1], m[2]] : ['css', part]
      if (kind === 'css') set = set.flatMap(r => [...r.querySelectorAll(arg)]).filter(visible)
      else if (kind === 'text') set = textMatches(set, arg)
      else if (kind === 'role') set = set.flatMap(r => [...r.querySelectorAll('*')]).filter(el => implicitRole(el) === arg && visible(el))
      else if (kind === 'closest') set = set.map(el => el.closest(arg)).filter(Boolean)
      else if (kind === 'up') set = set.map(el => { let n = Number(arg); while (n-- > 0 && el) el = el.parentElement; return el }).filter(Boolean)
      else if (kind === 'nth') set = set[Number(arg)] ? [set[Number(arg)]] : []
      set = [...new Set(set)]
    }
    return set
  }
  const describe = (el) => {
    const r = el.getBoundingClientRect()
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean) : []
    const s = getComputedStyle(el)
    const surface = [
      s.boxShadow !== 'none' && 'shadow',
      parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && 'border',
      !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) && 'fill',
    ].filter(Boolean).join('+')
    return {
      tag: el.tagName.toLowerCase(),
      role: implicitRole(el) || undefined,
      id: el.id || undefined,
      classes: cls.slice(0, 8).join(' ') + (cls.length > 8 ? ' …' : ''),
      size: Math.round(r.width) + 'x' + Math.round(r.height),
      surface: surface || undefined,
      text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
    }
  }
  const shadowReach = (el) => {
    const pad = { top: 0, right: 0, bottom: 0, left: 0 }
    const value = getComputedStyle(el).boxShadow
    if (!value || value === 'none') return pad
    for (const layer of value.split(/,(?![^(]*\))/)) {
      if (/\binset\b/.test(layer)) continue
      const nums = (layer.replace(/rgba?\([^)]*\)|#[0-9a-f]+|[a-z]+\([^)]*\)/gi, '').match(/-?[\d.]+px/g) || []).map(parseFloat)
      const [x = 0, y = 0, blur = 0, spread = 0] = nums
      const reach = blur + spread
      pad.top = Math.max(pad.top, reach - y)
      pad.bottom = Math.max(pad.bottom, reach + y)
      pad.left = Math.max(pad.left, reach - x)
      pad.right = Math.max(pad.right, reach + x)
    }
    for (const k in pad) pad[k] = Math.ceil(Math.max(0, pad[k]))
    return pad
  }
  const saved = []
  const force = (el, prop, value) => {
    saved.push([el, el.getAttribute('style')])
    el.style.setProperty(prop, value, 'important')
  }
  const isolate = (target) => {
    for (let el = target; el && el !== document.documentElement; el = el.parentElement) {
      for (const sib of el.parentElement ? el.parentElement.children : []) {
        if (sib !== el && !['SCRIPT', 'STYLE', 'LINK', 'HEAD'].includes(sib.tagName)) force(sib, 'opacity', '0')
      }
      if (el === target) continue
      for (const [p, v] of [['background', 'transparent'], ['box-shadow', 'none'], ['border-color', 'transparent'], ['outline', 'none'], ['backdrop-filter', 'none']]) force(el, p, v)
    }
    for (const el of [document.documentElement, document.body]) force(el, 'background', 'transparent')
  }
  const restore = () => {
    for (const [el, style] of saved.reverse()) style === null ? el.removeAttribute('style') : el.setAttribute('style', style)
    saved.length = 0
  }
  const settle = async () => {
    await document.fonts.ready
    for (const a of document.getAnimations()) {
      try { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish() } catch {}
    }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  }
  window.__captureUi = { resolveLocator, describe, shadowReach, isolate, restore, settle }
})()`

async function main() {
    const config = parseArgs(process.argv.slice(2))
    const browser = config.cdp ? null : await launchChrome()
    let page
    try {
        const endpoint = config.cdp ?? browser.http
        page = await connect(await pageSocketUrl(endpoint, config.cdp ? null : 'about:blank'))
        const errors = []
        page.on((msg) => {
            if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
        })
        await page.send('Runtime.enable')
        await page.send('Page.enable')
        await page.send('Emulation.setDeviceMetricsOverride', {
            width: config.viewport.width, height: config.viewport.height,
            deviceScaleFactor: config.scale, mobile: false,
        })
        const goto = async (url) => {
            const loaded = new Promise(r => page.on(m => m.method === 'Page.loadEventFired' && r()))
            const nav = await page.send('Page.navigate', { url })
            if (nav.errorText) throw new Error(`cannot load ${url}: ${nav.errorText}`)
            await Promise.race([loaded, sleep(30000)])
        }
        if (config.url) await goto(config.url)

        const evaluate = async (expression) => {
            await page.send('Runtime.evaluate', { expression: PAGE_HELPERS })
            const res = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
            if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text)
            return res.result.value
        }
        const locate = async (locator, { all = false } = {}) => {
            const deadline = Date.now() + config.timeout
            while (true) {
                const found = await evaluate(`(() => {
                    const set = __captureUi.resolveLocator(${JSON.stringify(locator)})
                    window.__captureTarget = set[0]
                    if (set[0]) set[0].scrollIntoView({ block: 'nearest', inline: 'nearest' })
                    return { count: set.length, items: set.slice(0, ${all ? 10 : 1}).map(__captureUi.describe) }
                })()`)
                if (found.count) return found
                if (Date.now() > deadline) throw new Error(`nothing matches ${locator}`)
                await sleep(200)
            }
        }
        const targetRect = () => evaluate(`(() => {
            const r = __captureTarget.getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height, scrollX, scrollY }
        })()`)
        const mouse = async (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, pointerType: 'mouse' })

        let lastStep
        for (const step of config.steps) {
            if (step.goto !== undefined) await goto(step.goto)
            else if (step.wait !== undefined) {
                if (/^\d+$/.test(step.wait)) await sleep(Number(step.wait))
                else await locate(step.wait)
            }
            else if (step.eval !== undefined) await evaluate(`(async () => (${step.eval}))()`)
            else if (step.type !== undefined) await page.send('Input.insertText', { text: step.type })
            else if (step.press !== undefined) {
                const keys = { Enter: [13, '\r'], Escape: [27, ''], Tab: [9, ''], ArrowDown: [40, ''], ArrowUp: [38, ''], Space: [32, ' '] }
                const [code, text] = keys[step.press] ?? fail(`unsupported key ${step.press}`)
                const key = step.press === 'Space' ? ' ' : step.press
                await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: step.press, windowsVirtualKeyCode: code, text })
                await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: step.press, windowsVirtualKeyCode: code })
            }
            else if (step.click !== undefined || step.hover !== undefined) {
                await locate(step.click ?? step.hover)
                const r = await targetRect()
                const x = r.x + r.width / 2
                const y = r.y + r.height / 2
                await mouse('mouseMoved', x, y)
                if (step.click !== undefined) {
                    await mouse('mousePressed', x, y)
                    await mouse('mouseReleased', x, y)
                }
                await sleep(150)
            }
            else if (step.probe !== undefined) {
                const found = await locate(step.probe, { all: true })
                const chain = await evaluate(`(() => {
                    const out = []
                    for (let el = __captureTarget, up = 0; el && el !== document.body && up < 12; el = el.parentElement, up++) out.push({ up, ...__captureUi.describe(el) })
                    return out
                })()`)
                process.stdout.write(`${JSON.stringify({ probe: step.probe, matches: found.count, first: found.items, ancestors: chain }, null, 2)}\n`)
            }
            else if (step.shot !== undefined) {
                const found = await locate(step.shot)
                if (!lastStep?.hover) {
                    await mouse('mouseMoved', config.viewport.width - 1, config.viewport.height - 1)
                    await sleep(150)
                }
                const background = step.background ?? 'transparent'
                await evaluate('__captureUi.settle()')
                const auto = await evaluate('__captureUi.shadowReach(__captureTarget)')
                const pad = step.padding === undefined || step.padding === 'auto'
                    ? auto
                    : Object.fromEntries(['top', 'right', 'bottom', 'left'].map(k => [k, Number(step.padding)]))
                if (background !== 'page') {
                    await evaluate('__captureUi.isolate(__captureTarget)')
                    await page.send('Emulation.setDefaultBackgroundColorOverride', {
                        color: background === 'white' ? { r: 255, g: 255, b: 255, a: 1 } : { r: 0, g: 0, b: 0, a: 0 },
                    })
                }
                let r = await targetRect()
                const needHeight = Math.ceil(r.y + r.height + pad.bottom)
                const grew = needHeight > config.viewport.height
                if (grew) {
                    await page.send('Emulation.setDeviceMetricsOverride', {
                        width: config.viewport.width, height: needHeight, deviceScaleFactor: config.scale, mobile: false,
                    })
                    await evaluate('__captureUi.settle()')
                    r = await targetRect()
                }
                const clip = {
                    x: Math.floor(r.x - pad.left + r.scrollX),
                    y: Math.floor(r.y - pad.top + r.scrollY),
                    scale: 1,
                }
                clip.width = Math.ceil(r.x + r.width + pad.right + r.scrollX) - clip.x
                clip.height = Math.ceil(r.y + r.height + pad.bottom + r.scrollY) - clip.y
                const shot = await page.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true })
                mkdirSync(dirname(resolve(step.out)), { recursive: true })
                writeFileSync(step.out, Buffer.from(shot.data, 'base64'))
                if (background !== 'page') {
                    await evaluate('__captureUi.restore()')
                    await page.send('Emulation.setDefaultBackgroundColorOverride', {})
                }
                if (grew) {
                    await page.send('Emulation.setDeviceMetricsOverride', {
                        width: config.viewport.width, height: config.viewport.height, deviceScaleFactor: config.scale, mobile: false,
                    })
                }
                process.stdout.write(`${JSON.stringify({
                    out: resolve(step.out),
                    pixels: `${Math.round(clip.width * config.scale)}x${Math.round(clip.height * config.scale)}`,
                    scale: config.scale,
                    padding: pad,
                    element: found.items[0],
                    matches: found.count,
                })}\n`)
            }
            if (step.wait === undefined) lastStep = step
        }
        if (errors.length) process.stderr.write(`capture-ui: page errors:\n  ${errors.slice(0, 5).join('\n  ')}\n`)
    }
    catch (error) {
        process.stderr.write(`capture-ui: ${error.message}\n`)
        process.exitCode = 1
    }
    finally {
        page?.close()
        browser?.close()
    }
}

main()
