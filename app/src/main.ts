import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import '@fontsource-variable/readex-pro'
import './style.css'
import { h, icon, redraw } from './dom'
import { Effects } from './effects'
import { fetchFile } from './file'
import { APP_LANG_CODES, loadText, PAGE_LANGS, shownLang, textDirection, textOf, type AppLang } from './i18n'
import { pageImage, piecesInUse } from './pageimage'
import { Pager } from './pager'
import { PageView } from './pageview'
import { Player } from './player'
import { answer, canQuiz, isCorrect, isOver, stars, startQuiz, type QuizState } from './quiz'
import { answerClip, clipsFor, nextAudible, opensPage, pageUnits, unitsFrom, type Clip } from './sequence'
import { closeSheet, contentsList, languageList, openSheet, settingsForm } from './sheets'
import { loadProgress, loadSettings, postponeUpdate, readingDirection, saveProgress, saveSettings, type Settings, updatePostponed, withHeard, withStars } from './store'
import type { Book, Lang, Page } from './types'
import { drawUpdatePanel, offerInstall, updatePanel } from './updatepanel'
import { updater, Updates } from './updates'

/** time spent on a page without a recording when pages turn by themselves, slide included */
const PASS_MS = 1100
const NEXT_QUESTION_MS = 750
/** pages loaded in advance, counted in the direction the reader is going */
const PREPARED = [1, 2, 3, -1] as const
const TOAST_MS = 3600
/** what is being read: a few boxes, from a box to the end of the page, or the whole page */
type Extent = 'part' | 'rest' | 'page'

const native = Capacitor.isNativePlatform()

class App {
  private settings: Settings = loadSettings()
  private progress = loadProgress()
  private view!: PageView
  private quiz: QuizState | undefined
  private extent: Extent = 'part'
  /** long press whose finger is still down */
  private press: { blocked: boolean } | undefined
  /** each play request cancels the previous one, even if its sound is still loading */
  private request = 0
  private langRequest = 0
  /** the current page could not be loaded */
  private incomplete = false
  private toastTimer = 0
  private questionTimer = 0
  private passTimer = 0
  /** right answer given, next question not asked yet: a double tap does not count */
  private betweenQuestions = false
  /** GitHub Android app only */
  private updates: Updates | undefined
  private readonly numbers: readonly number[]

  private readonly stage = h('main', { class: 'stage' })
  private readonly top = h('header', { class: 'top' })
  private readonly bottom = h('footer', { class: 'bottom' })
  private readonly live = h('div', { class: 'unseen', 'aria-live': 'assertive' })
  private readonly toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' })
  private readonly pager = new Pager(this.stage, {
    beside: (number, step) => this.numbers[this.numbers.indexOf(number) + step],
    build: (number) => this.build(number),
    rtl: () => this.rtl,
    turn: (step) => this.turn(step),
  })
  private readonly effects = new Effects()
  private readonly player = new Player({
    onClip: (clip, echoing) => this.onClip(clip, echoing),
    onStop: (finished) => this.onStop(finished),
    onError: (error) => {
      if (this.press && error instanceof DOMException && error.name === 'NotAllowedError') {
        this.press.blocked = true
        return
      }
      console.error('Playback failed', error)
      this.say(this.t.soundError)
    },
  })

  /** settled once the first page is on screen */
  readonly opened: Promise<unknown>

  constructor(root: HTMLElement, private readonly book: Book) {
    this.numbers = [0, ...book.pages.map((p) => p.n)]
    root.append(this.top, this.stage, this.bottom, this.toast, this.live)
    this.listen()
    this.show(this.fromHash() ?? this.settings.page, 0)
    this.opened = this.view.ready
    if (Capacitor.isPluginAvailable('Updater')) void this.startUpdates().catch((error: unknown) => console.error('Updates unavailable', error))
  }

  private async startUpdates(): Promise<void> {
    const { version } = await NativeApp.getInfo()
    const updates = new Updates(updater, version, () => this.drawUpdates())
    this.updates = updates
    if (!this.settings.autoUpdate || !(await updates.atLaunch())) return
    // the student may have started meanwhile: do not interrupt, the settings button shows a dot
    if (this.player.playing || this.quiz || document.querySelector('dialog[open]') || updatePostponed()) return
    postponeUpdate()
    offerInstall(updates, this.settings.ui)
  }

  private drawUpdates(): void {
    const { t, updates } = this
    const button = this.top.querySelector('[data-key="settings"]')
    button?.classList.toggle('news', !!updates?.waiting)
    button?.setAttribute('aria-label', updates?.waiting ? `${t.settings} (${t.updates})` : t.settings)
    const panel = document.querySelector<HTMLElement>('.updates')
    if (panel && updates) drawUpdatePanel(panel, updates, this.settings.ui)
  }

  private get t() {
    return textOf(this.settings.ui)
  }

  private get page(): Page | undefined {
    return this.book.pages.find((p) => p.n === this.settings.page)
  }

  private get uiDirection() {
    return textDirection(shownLang(this.settings.ui))
  }

  /** direction in which pages turn, independent from the app language */
  private get rtl(): boolean {
    return readingDirection(this.settings) === 'rtl'
  }

  private fromHash(): number | undefined {
    const n = Number(/^#\/(\d{1,3})$/.exec(location.hash)?.[1])
    return this.numbers.includes(n) ? n : undefined
  }

  /** Requests again what was loaded before offline mode was ready, so that it gets cached. */
  private keepOffline(): void {
    const sound = this.page?.sound ? [this.audioUrl()] : []
    for (const url of [...piecesInUse(), ...sound]) fetch(url).catch((error: unknown) => console.warn('Not cached for offline use', error))
  }

  private listen(): void {
    navigator.serviceWorker?.addEventListener('controllerchange', () => this.keepOffline())
    if (native) void NativeApp.addListener('backButton', () => this.goBack())
    addEventListener('hashchange', () => {
      const n = this.fromHash()
      if (n !== undefined && n !== this.settings.page) this.show(n, 0)
    })
    addEventListener('online', () => this.incomplete && this.show(this.settings.page, 0))
    addEventListener('keydown', (event) => {
      if (document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'ArrowLeft') this.turn(this.rtl ? 1 : -1)
      if (event.key === 'ArrowRight') this.turn(this.rtl ? -1 : 1)
      if (event.key === 'Escape') this.player.stop()
    })
    // any touch or key while passing over a page without a recording: the reader wants to stay on it
    // (click: screen readers send nothing else)
    for (const type of ['pointerdown', 'keydown', 'click']) addEventListener(type, () => window.clearTimeout(this.passTimer), true)
  }

  /** Android back button: closes the top panel, then the quiz, then the app. */
  private goBack(): void {
    const sheet = [...document.querySelectorAll('dialog')].filter((dialog) => dialog.open).at(-1)
    if (sheet) closeSheet(sheet)
    else if (this.quiz) this.leaveQuiz()
    else void NativeApp.exitApp()
  }

  private update(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch }
    saveSettings(this.settings)
  }

  private turn(direction: 1 | -1): void {
    const next = this.numbers[this.numbers.indexOf(this.settings.page) + direction]
    if (next !== undefined) this.show(next, direction)
  }

  private show(number: number, direction: -1 | 0 | 1): void {
    this.request++
    window.clearTimeout(this.passTimer)
    this.incomplete = false
    this.player.stop()
    this.quiz = undefined
    this.update({ page: this.numbers.includes(number) ? number : 0 })
    history.replaceState(null, '', `#/${this.settings.page}`)
    document.documentElement.lang = shownLang(this.settings.ui)
    document.documentElement.dir = this.uiDirection
    document.title = this.t.title
    this.view = this.pager.show(this.settings.page, direction)
    this.drawBars()
    void this.prepare(this.view, direction || 1)
  }

  private build(number: number): PageView {
    const view: PageView = new PageView(this.book.pages.find((p) => p.n === number), number, this.settings.lang, this.t, {
      unit: (index) => this.onUnit(index),
      units: (list) => void this.playUnits(list),
      from: (index) => this.view === view && this.readFrom(index), // the page may have turned under the finger
      canHold: () => !this.quiz,
      failed: (error) => {
        if (this.view !== view) {
          console.warn('Page not prepared', error) // tried again when it comes on screen
          return
        }
        console.error('Page not shown', error)
        this.incomplete = true
        this.say(this.t.bookError)
      },
    })
    return view
  }

  /** What comes next: first the page on screen, then those around it, then the sound. */
  private async prepare(view: PageView, direction: 1 | -1): Promise<void> {
    const { lang, page } = this.settings
    const at = this.numbers.indexOf(page)
    const load = async (number: number | undefined): Promise<void> => {
      if (number !== undefined) await pageImage(lang, number).catch((error: unknown) => console.warn('Page not prepared', error))
    }
    await load(page)
    if (this.view === view) await Promise.all(PREPARED.map((step) => load(this.numbers[at + step * direction])))
    // the reader may be further by now
    if (this.view === view && this.page?.sound) this.player.load(this.audioUrl()).catch((error: unknown) => console.warn('Sound not preloaded', error))
  }

  private audioUrl(page = this.settings.page): string {
    return `./audio/abdullah/${String(page).padStart(3, '0')}.mp3`
  }

  private onUnit(index: number): void {
    if (this.quiz) this.onAnswer(index)
    else void this.playUnits([index])
  }

  /** Long press: reads from this box to the end of the page, then goes on if pages turn by themselves. */
  private readFrom(index: number): void {
    const { page } = this
    if (!page) return
    this.pager.letGo()
    const start = (): void => void this.playUnits(unitsFrom(page, index), opensPage(page, index) ? 'page' : 'rest')
    // a browser may refuse any sound until the first touch is over: it then starts when the finger is lifted
    const press = (this.press = { blocked: false })
    const over = ({ type }: Event): void => {
      removeEventListener('pointerup', over, true)
      removeEventListener('pointercancel', over, true)
      if (this.press === press) this.press = undefined
      if (press.blocked && type === 'pointerup') start()
    }
    addEventListener('pointerup', over, true)
    addEventListener('pointercancel', over, true)
    start()
  }

  private async playUnits(units: readonly number[], extent: Extent = 'part'): Promise<void> {
    const page = this.page
    if (!page || this.quiz) return
    await this.playClips(clipsFor(page, units, this.settings.lang), extent)
  }

  private async playClips(clips: readonly Clip[], extent: Extent = 'part', plain = false): Promise<void> {
    const request = ++this.request
    try {
      await this.player.load(this.audioUrl())
    } catch (error) {
      console.error('Sound not found', error)
      this.say(this.t.soundError)
      return
    }
    if (request !== this.request) return
    this.extent = extent
    if (extent !== 'part' && this.settings.autoTurn) this.fetchAhead()
    const { echo, rate, times, silence } = this.settings
    void this.player.play(clips, plain ? { echo: false, rate, times: 1, silence } : { echo, rate, times, silence })
    this.drawBars()
  }

  /** On the website, the browser keeps the next recording ready, so that reading goes on without a wait. */
  private fetchAhead(): void {
    const next = nextAudible(this.book.pages, this.settings.page)
    if (next !== undefined && !native) fetch(this.audioUrl(next)).catch((error: unknown) => console.warn('Sound not preloaded', error))
  }

  private onClip(clip: Clip, echoing: boolean): void {
    if (!this.quiz) this.view.highlight(clip, echoing)
  }

  private onStop(finished: boolean): void {
    this.view.highlight(undefined)
    if (finished && this.extent !== 'part' && !this.quiz) {
      if (this.extent === 'page') {
        this.progress = withHeard(this.progress, this.settings.page)
        saveProgress(this.progress)
      }
      if (this.settings.autoTurn && nextAudible(this.book.pages, this.settings.page) !== undefined) {
        this.goOn()
        return
      }
    }
    this.drawBars()
  }

  /** Turns the page and reads it. A page without a recording is shown for a moment, then passed. */
  private goOn(): void {
    this.turn(1)
    if (this.page?.sound) void this.playUnits(pageUnits(this.page), 'page')
    else this.passTimer = window.setTimeout(() => document.querySelector('dialog[open]') || this.goOn(), PASS_MS)
  }

  private beginQuiz(): void {
    if (!this.page) return
    this.player.stop()
    this.quiz = startQuiz(this.page, this.settings.lang)
    this.drawBars()
    this.ask()
  }

  private ask(): void {
    window.clearTimeout(this.questionTimer)
    this.betweenQuestions = false
    if (!this.quiz || !this.page || isOver(this.quiz)) return
    const clip = answerClip(this.page, this.quiz.questions[this.quiz.index], this.settings.lang)
    if (clip) void this.playClips([clip], 'part', true)
  }

  private onAnswer(index: number): void {
    if (!this.quiz || !this.page || this.betweenQuestions || isOver(this.quiz) || !this.page.u[index].q) return
    const right = isCorrect(this.page, this.quiz, index)
    this.betweenQuestions = right
    this.quiz = answer(this.page, this.quiz, index)
    // the voice stops, the effect plays, then the question is repeated or the next one is asked
    this.request++
    this.player.stop()
    void this.effects.play(right ? 'right' : 'wrong')
    this.view.mark(index, right ? 'right' : 'wrong')
    this.live.textContent = ''
    this.live.textContent = right ? this.t.right : this.t.wrong
    if (isOver(this.quiz)) {
      this.progress = withStars(this.progress, this.settings.page, stars(this.quiz.score, this.quiz.questions.length))
      saveProgress(this.progress)
    }
    this.drawBars()
    window.clearTimeout(this.questionTimer)
    this.questionTimer = window.setTimeout(() => this.ask(), NEXT_QUESTION_MS)
  }

  private leaveQuiz(): void {
    this.request++ // the question may still be loading
    this.quiz = undefined
    this.player.stop()
    this.drawBars()
  }

  private say(message: string): void {
    // an open panel covers everything else, so the message goes inside it
    ;([...document.querySelectorAll('dialog[open]')].at(-1) ?? this.top.parentElement)?.append(this.toast)
    this.toast.textContent = message
    this.toast.classList.add('show')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), TOAST_MS)
  }

  private openContents(): void {
    const go = (page: number): void => {
      closeSheet(sheet)
      this.show(page, 0)
    }
    const showArabicTitles = (arabicTitles: boolean): void => this.update({ arabicTitles })
    const sheet = openSheet(this.t.contents, this.t.close, contentsList(this.book, this.settings, this.progress, { go, showArabicTitles }), 'start')
  }

  private openSettings(): HTMLDialogElement {
    const change = (patch: Partial<Settings>): void => {
      this.update(patch)
      if (patch.autoUpdate !== undefined) {
        if (patch.autoUpdate) void this.updates?.atLaunch()
        return
      }
      if (patch.direction) {
        this.pager.prepare() // the neighbours change sides
        this.drawBars()
        return
      }
      this.player.stop()
      this.drawBars()
    }
    const sheet = openSheet(this.t.settings, this.t.close, settingsForm(this.settings, { change, chooseAppLang: () => this.openAppLangs(sheet), choosePageLang: () => this.openPageLangs(sheet) }, this.updates && updatePanel(this.updates, this.settings.ui)), 'end')
    // the original button may have been redrawn: give it the focus back on close
    sheet.addEventListener('close', () => {
      if (!document.querySelector('dialog[open]')) this.top.querySelector<HTMLElement>('[data-key="settings"]')?.focus()
    })
    return sheet
  }

  /** Texts and default direction may have changed: the panel is redrawn in the same place. */
  private reopenSettings(sheet: HTMLDialogElement, focus: string): void {
    const { scrollTop } = sheet
    closeSheet(sheet)
    const reopened = this.openSettings()
    reopened.classList.add('still')
    reopened.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
    reopened.scrollTo(0, scrollTop)
  }

  private openAppLangs(settings: HTMLDialogElement): void {
    const list = this.openList(this.t.appLang, languageList(APP_LANG_CODES, this.settings.ui, this.settings.ui, (code) => void this.changeAppLang(code, list, settings)))
  }

  private openPageLangs(settings: HTMLDialogElement): void {
    const pick = (lang: Lang): void => {
      this.update({ lang })
      closeSheet(list)
      this.show(this.settings.page, 0)
      this.reopenSettings(settings, '[data-key="lang"]')
    }
    const list = this.openList(this.t.edition, languageList(PAGE_LANGS, this.settings.lang, this.settings.ui, pick))
  }

  private openList(title: string, content: HTMLElement): HTMLDialogElement {
    const list = openSheet(title, this.t.close, content, 'end')
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
    return list
  }

  private async changeAppLang(ui: AppLang, list: HTMLDialogElement, settings: HTMLDialogElement): Promise<void> {
    const request = ++this.langRequest
    try {
      await loadText(ui)
    } catch (error) {
      console.error('Language not loaded', error)
      this.say(this.t.bookError)
      return
    }
    if (request !== this.langRequest || !list.open) return // another language was chosen meanwhile, or the panel was closed
    this.update({ ui })
    closeSheet(list)
    this.show(this.settings.page, 0)
    this.reopenSettings(settings, '[data-key="ui"]')
  }

  private drawBars(): void {
    const { t, page } = this
    const chapter = this.book.chapters.find((c) => c.n === page?.ch)
    redraw(this.top, [
      h('button', { class: 'tool', 'data-key': 'contents', type: 'button', 'aria-label': t.contents, title: t.contents, onclick: () => this.openContents() }, icon('menu')),
      h('p', {}, h('b', {}, chapter ? t.chapters[chapter.n - 1] : t.title), chapter ? h('span', {}, `${t.chapter} ${chapter.n}`) : null),
      h('button', { class: 'tool', 'data-key': 'settings', type: 'button', 'aria-label': t.settings, title: t.settings, onclick: () => this.openSettings() }, icon('tune')),
    ])
    this.drawUpdates()
    this.stage.classList.toggle('quizzing', !!this.quiz)
    redraw(this.bottom, this.quiz ? this.quizBar(this.quiz) : this.playBar())
  }

  private playBar(): HTMLElement[] {
    const { t, page } = this
    const at = this.numbers.indexOf(this.settings.page)
    const audible = !!page?.sound
    const arrow = (direction: 1 | -1) =>
      h('button', { class: 'tool arrow', 'data-key': `turn${direction}`, type: 'button', disabled: this.numbers[at + direction] === undefined, 'aria-label': direction > 0 ? t.next : t.previous, title: direction > 0 ? t.next : t.previous, onclick: () => this.turn(direction) }, icon((direction > 0) === this.rtl ? 'left' : 'right'))
    const playing = this.player.playing
    const main = h('button', { class: 'main', 'data-key': 'play', type: 'button', disabled: !audible, 'aria-label': playing ? t.stop : t.playPage, title: audible ? (playing ? t.stop : t.playPage) : t.noSound, onclick: () => (playing ? this.player.stop() : page && void this.playUnits(pageUnits(page), 'page')) }, icon(playing ? 'stop' : 'play'))
    const echo = h('button', { class: 'mode', 'data-key': 'echo', type: 'button', disabled: !audible, 'aria-pressed': String(this.settings.echo), title: t.repeatHelp, onclick: () => { this.player.stop(); this.update({ echo: !this.settings.echo }); this.drawBars() } }, icon('mic'), h('span', {}, t.repeat))
    const quiz = h('button', { class: 'mode', 'data-key': 'quiz', type: 'button', disabled: !page || !canQuiz(page, this.settings.lang), title: t.quizStart, onclick: () => this.beginQuiz() }, icon('ear'), h('span', {}, t.quiz))
    // the interface and the book can run in opposite directions: each arrow stays on the side it points to
    const first = (this.uiDirection === 'rtl') === this.rtl ? -1 : 1
    return [arrow(first), echo, main, quiz, arrow(first === 1 ? -1 : 1)]
  }

  private quizBar(quiz: QuizState): HTMLElement[] {
    const { t } = this
    const total = quiz.questions.length
    const leave = h('button', { class: 'tool', 'data-key': 'leave', type: 'button', 'aria-label': t.quizLeave, title: t.quizLeave, onclick: () => this.leaveQuiz() }, icon('close'))
    if (isOver(quiz)) {
      const won = stars(quiz.score, total)
      return [
        leave,
        h('p', { class: 'result', role: 'status' }, h('b', { class: 'stars', 'aria-label': `${won}/3` }, '★'.repeat(won), h('i', {}, '★'.repeat(3 - won))), `${t.quizEnd} : ${quiz.score}/${total}`),
        h('button', { class: 'wide', type: 'button', onclick: () => this.beginQuiz() }, t.quizRetry),
      ]
    }
    return [
      leave,
      h('p', { class: 'result' }, t.quizStart, h('span', { class: 'dots', role: 'img', 'aria-label': `${quiz.index + 1}/${total}` }, ...quiz.questions.map((_, i) => h('i', { class: i < quiz.index ? 'done' : i === quiz.index ? 'now' : '' })))),
      h('button', { class: 'wide', 'data-key': 'again', type: 'button', onclick: () => this.ask() }, icon('ear'), t.quizAgain),
    ]
  }
}

async function start(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app')
  if (!root) throw new Error('#app is missing')
  const { ui, lang, page } = loadSettings()
  const linked = Number(/^#\/(\d{1,3})$/.exec(location.hash)?.[1] ?? page)
  pageImage(lang, linked).catch(() => undefined) // without waiting for the book: the page asks again, and reports any problem
  // without the translation the app still opens, in English
  await loadText(ui).catch((error: unknown) => console.warn('Language not loaded', error))
  try {
    const response = await fetchFile('./data/book.json')
    const app = new App(root, (await response.json()) as Book)
    await app.opened
  } catch (error) {
    console.error('Book not loaded', error)
    root.append(h('p', { class: 'fatal', role: 'alert' }, textOf(ui).bookError))
  }
}

void start().then(() => {
  // In the Android app every file is already bundled. Elsewhere, offline mode downloads after the first page.
  if ('serviceWorker' in navigator && import.meta.env.PROD && window.isSecureContext && !native)
    navigator.serviceWorker.register('./sw.js').catch((error: unknown) => console.warn('Offline mode unavailable', error))
})
