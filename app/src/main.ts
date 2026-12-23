import '@fontsource-variable/readex-pro'
import './style.css'
import { h, icon, redraw } from './dom'
import { TEXTS } from './i18n'
import { PageView, imageUrl } from './pageview'
import { Player } from './player'
import { answer, canQuiz, isCorrect, isOver, stars, startQuiz, type QuizState } from './quiz'
import { answerClip, clipsFor, pageUnits, type Clip } from './sequence'
import { contentsList, openSheet, settingsForm } from './sheets'
import { loadProgress, loadSettings, readingDirection, saveProgress, saveSettings, type Settings, withHeard, withStars } from './store'
import type { Book, Page, Reader } from './types'

const SWIPE_PX = 48
const NEXT_QUESTION_MS = 750
const TOAST_MS = 3600

class App {
  private settings: Settings = loadSettings()
  private progress = loadProgress()
  private view!: PageView
  private quiz: QuizState | undefined
  private wholePage = false
  /** chaque demande de lecture annule la précédente, même si son son se charge encore */
  private request = 0
  private toastTimer = 0
  private readonly numbers: readonly number[]

  private readonly stage = h('main', { class: 'stage' })
  private readonly top = h('header', { class: 'top' })
  private readonly bottom = h('footer', { class: 'bottom' })
  private readonly live = h('div', { class: 'unseen', 'aria-live': 'assertive' })
  private readonly toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' })
  private readonly player = new Player({
    onClip: (clip, echoing) => this.onClip(clip, echoing),
    onStop: (finished) => this.onStop(finished),
    onError: (error) => {
      console.error('Lecture impossible', error)
      this.say(this.t.soundError)
    },
  })

  constructor(root: HTMLElement, private readonly book: Book) {
    this.numbers = [0, ...book.pages.map((p) => p.n)]
    root.append(this.top, this.stage, this.bottom, this.toast, this.live)
    this.listen()
    this.show(this.fromHash() ?? this.settings.page, 0)
  }

  private get t() {
    return TEXTS[this.settings.ui]
  }

  private get page(): Page | undefined {
    return this.book.pages.find((p) => p.n === this.settings.page)
  }

  /** sens dans lequel on tourne les pages, indépendant de la langue de l'application */
  private get rtl(): boolean {
    return readingDirection(this.settings) === 'rtl'
  }

  private get reader(): Reader {
    const available = this.page?.readers ?? []
    return available.includes(this.settings.reader) ? this.settings.reader : 'abdullah'
  }

  private fromHash(): number | undefined {
    const n = Number(/^#\/(\d{1,3})$/.exec(location.hash)?.[1])
    return this.numbers.includes(n) ? n : undefined
  }

  private listen(): void {
    addEventListener('hashchange', () => {
      const n = this.fromHash()
      if (n !== undefined && n !== this.settings.page) this.show(n, 0)
    })
    addEventListener('keydown', (event) => {
      if (document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'ArrowLeft') this.turn(this.rtl ? 1 : -1)
      if (event.key === 'ArrowRight') this.turn(this.rtl ? -1 : 1)
      if (event.key === 'Escape') this.player.stop()
    })
    let from: { x: number; y: number } | undefined
    this.stage.addEventListener('pointerdown', (e) => (from = e.isPrimary ? { x: e.clientX, y: e.clientY } : undefined))
    this.stage.addEventListener('pointercancel', () => (from = undefined))
    this.stage.addEventListener('click', (event) => {
      // detail = 0 : activation au clavier ou par un lecteur d'écran, sans position réelle
      const dx = from && event.detail ? event.clientX - from.x : 0
      from = undefined
      if (Math.abs(dx) > SWIPE_PX) event.stopPropagation()
    }, true)
    this.stage.addEventListener('pointerup', (e) => {
      if (!from || (visualViewport?.scale ?? 1) > 1.05) return
      const dx = e.clientX - from.x
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 1.6 * Math.abs(e.clientY - from.y)) this.turn((dx > 0) === this.rtl ? 1 : -1)
    })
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
    this.player.stop()
    this.quiz = undefined
    this.update({ page: this.numbers.includes(number) ? number : 0 })
    history.replaceState(null, '', `#/${this.settings.page}`)
    document.documentElement.lang = this.settings.ui
    document.documentElement.dir = this.settings.ui === 'ar' ? 'rtl' : 'ltr'
    document.title = this.t.title
    this.view = new PageView(this.page, this.settings.page, this.settings.lang, this.t, {
      unit: (index) => this.onUnit(index),
      units: (list) => void this.playUnits(list),
    })
    if (direction) this.view.root.classList.add((direction > 0) === this.rtl ? 'from-left' : 'from-right')
    this.stage.replaceChildren(this.view.root)
    this.drawBars()
    this.prepareNext()
  }

  private prepareNext(): void {
    const next = this.numbers[this.numbers.indexOf(this.settings.page) + 1]
    if (next !== undefined) new Image().src = imageUrl(this.settings.lang, next)
    if (this.page?.readers.length) this.player.load(this.audioUrl()).catch((error: unknown) => console.warn('Son non préchargé', error))
  }

  private audioUrl(): string {
    return `./audio/${this.reader}/${String(this.settings.page).padStart(3, '0')}.mp3`
  }

  private onUnit(index: number): void {
    if (this.quiz) this.onAnswer(index)
    else void this.playUnits([index])
  }

  private async playUnits(units: readonly number[], whole = false): Promise<void> {
    const page = this.page
    if (!page || this.quiz) return
    await this.playClips(clipsFor(page, units, this.reader, this.settings.lang), whole)
  }

  private async playClips(clips: readonly Clip[], whole = false, plain = false): Promise<void> {
    const request = ++this.request
    try {
      await this.player.load(this.audioUrl())
    } catch (error) {
      console.error('Son introuvable', error)
      this.say(this.t.soundError)
      return
    }
    if (request !== this.request) return
    this.wholePage = whole
    const { echo, rate, times } = this.settings
    void this.player.play(clips, plain ? { echo: false, rate, times: 1 } : { echo, rate, times })
    this.drawBars()
  }

  private onClip(clip: Clip, echoing: boolean): void {
    if (!this.quiz) this.view.highlight(clip, echoing)
  }

  private onStop(finished: boolean): void {
    this.view.highlight(undefined)
    if (finished && this.wholePage && !this.quiz) {
      this.progress = withHeard(this.progress, this.settings.page)
      saveProgress(this.progress)
      if (this.settings.autoTurn && this.numbers.at(-1) !== this.settings.page) {
        this.turn(1)
        if (this.page?.readers.length) void this.playUnits(pageUnits(this.page), true)
        return
      }
    }
    this.drawBars()
  }

  private beginQuiz(): void {
    if (!this.page) return
    this.player.stop()
    this.quiz = startQuiz(this.page, this.settings.lang)
    this.drawBars()
    this.ask()
  }

  private ask(): void {
    if (!this.quiz || !this.page || isOver(this.quiz)) return
    const clip = answerClip(this.page, this.quiz.questions[this.quiz.index], this.reader, this.settings.lang)
    if (clip) void this.playClips([clip], false, true)
  }

  private onAnswer(index: number): void {
    if (!this.quiz || !this.page || isOver(this.quiz) || !this.page.u[index].q) return
    const right = isCorrect(this.page, this.quiz, index)
    this.quiz = answer(this.page, this.quiz, index)
    this.view.mark(index, right ? 'right' : 'wrong')
    this.live.textContent = ''
    this.live.textContent = right ? this.t.right : this.t.wrong
    if (isOver(this.quiz)) {
      this.progress = withStars(this.progress, this.settings.page, stars(this.quiz.score, this.quiz.questions.length))
      saveProgress(this.progress)
    }
    this.drawBars()
    const page = this.settings.page
    window.setTimeout(() => page === this.settings.page && this.ask(), NEXT_QUESTION_MS)
  }

  private leaveQuiz(): void {
    this.quiz = undefined
    this.player.stop()
    this.drawBars()
  }

  private say(message: string): void {
    // un panneau ouvert recouvre tout le reste : le message s'affiche alors dedans
    ;(document.querySelector('dialog[open]') ?? this.top.parentElement)?.append(this.toast)
    this.toast.textContent = message
    this.toast.classList.add('show')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), TOAST_MS)
  }

  private openContents(): void {
    const sheet = openSheet(this.t.contents, this.t.close, contentsList(this.book, this.settings, this.progress, (page) => {
      sheet.close()
      this.show(page, 0)
    }))
  }

  private openSettings(): void {
    const sheet = openSheet(this.t.settings, this.t.close, settingsForm(this.settings, (patch) => {
      this.update(patch)
      if (patch.direction) {
        this.drawBars()
        return
      }
      if (patch.ui || patch.lang) {
        this.show(this.settings.page, 0)
        // textes et sens par défaut peuvent changer : le panneau est redessiné au même endroit
        const { scrollTop } = sheet
        sheet.close()
        this.openSettings()
        const reopened = document.querySelector<HTMLElement>('dialog[open]')
        reopened?.querySelector<HTMLElement>(`input[name="${patch.ui ? 'ui' : 'lang'}"]:checked`)?.focus({ preventScroll: true })
        reopened?.scrollTo(0, scrollTop)
        return
      }
      this.player.stop()
      if (patch.reader && this.page?.readers.length && !this.page.readers.includes(patch.reader)) this.say(this.t.readerMissing)
      this.drawBars()
    }))
    // le bouton d'origine a pu être redessiné : on lui rend le focus à la fermeture
    sheet.addEventListener('close', () => {
      if (!document.querySelector('dialog[open]')) this.top.querySelector<HTMLElement>('[data-key="settings"]')?.focus()
    })
  }

  private drawBars(): void {
    const { t, page } = this
    const chapter = this.book.chapters.find((c) => c.n === page?.ch)
    redraw(this.top, [
      h('button', { class: 'tool', 'data-key': 'contents', type: 'button', 'aria-label': t.contents, title: t.contents, onclick: () => this.openContents() }, icon('menu')),
      h('p', {}, h('b', {}, chapter ? chapter.t[this.settings.ui] : t.title), chapter ? h('span', {}, `${t.chapter} ${chapter.n}`) : null),
      h('button', { class: 'tool', 'data-key': 'settings', type: 'button', 'aria-label': t.settings, title: t.settings, onclick: () => this.openSettings() }, icon('tune')),
    ])
    this.stage.classList.toggle('quizzing', !!this.quiz)
    redraw(this.bottom, this.quiz ? this.quizBar(this.quiz) : this.playBar())
  }

  private playBar(): HTMLElement[] {
    const { t, page } = this
    const at = this.numbers.indexOf(this.settings.page)
    const audible = !!page?.readers.length
    const arrow = (direction: 1 | -1) =>
      h('button', { class: 'tool arrow', 'data-key': `turn${direction}`, type: 'button', disabled: this.numbers[at + direction] === undefined, 'aria-label': direction > 0 ? t.next : t.previous, title: direction > 0 ? t.next : t.previous, onclick: () => this.turn(direction) }, icon((direction > 0) === this.rtl ? 'left' : 'right'))
    const playing = this.player.playing
    const main = h('button', { class: 'main', 'data-key': 'play', type: 'button', disabled: !audible, 'aria-label': playing ? t.stop : t.playPage, title: audible ? (playing ? t.stop : t.playPage) : t.noSound, onclick: () => (playing ? this.player.stop() : page && void this.playUnits(pageUnits(page), true)) }, icon(playing ? 'stop' : 'play'))
    const echo = h('button', { class: 'mode', 'data-key': 'echo', type: 'button', disabled: !audible, 'aria-pressed': String(this.settings.echo), title: t.repeatHelp, onclick: () => { this.player.stop(); this.update({ echo: !this.settings.echo }); this.drawBars() } }, icon('mic'), h('span', {}, t.repeat))
    const quiz = h('button', { class: 'mode', 'data-key': 'quiz', type: 'button', disabled: !page || !canQuiz(page, this.settings.lang), title: t.quizStart, onclick: () => this.beginQuiz() }, icon('ear'), h('span', {}, t.quiz))
    // l'interface et le livre peuvent avoir des sens opposés : chaque flèche reste du côté qu'elle montre
    const first = (this.settings.ui === 'ar') === this.rtl ? -1 : 1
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
  if (!root) throw new Error('#app absent')
  try {
    const response = await fetch('./data/book.json')
    if (!response.ok) throw new Error(`book.json: HTTP ${response.status}`)
    new App(root, (await response.json()) as Book)
  } catch (error) {
    console.error('Livre non chargé', error)
    root.append(h('p', { class: 'fatal', role: 'alert' }, TEXTS[loadSettings().ui].bookError))
  }
}

void start()
// Dans l'app Android, tous les fichiers sont déjà embarqués.
const native = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true
if ('serviceWorker' in navigator && import.meta.env.PROD && window.isSecureContext && !native) {
  navigator.serviceWorker.register('./sw.js').catch((error: unknown) => console.warn('Mode hors connexion indisponible', error))
}
