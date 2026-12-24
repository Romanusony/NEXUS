import { Notification } from 'electron'
import { evaluate, variables, weatherRule, type Rule } from '@shared/weather'
import type { NexusDatabase } from '../db/database'
import type { LocalLinks } from './local-links'
import { forecast } from './weather'
export class WeatherRules {
  private active = new Set<string>()
  private events: string[] = []
  private rules: Rule[] = []
  private timer: ReturnType<typeof setInterval>
  private revision = 0
  constructor(
    private db: NexusDatabase,
    private links: LocalLinks
  ) {
    try {
      this.rules = weatherRule
        .array()
        .max(20)
        .parse(JSON.parse(db.getSetting('meteo.rules') ?? '[]'))
      this.active = new Set(JSON.parse(db.getSetting('meteo.active') ?? '[]'))
      this.events = JSON.parse(db.getSetting('meteo.events') ?? '[]')
    } catch {
      this.events = ['Configuration météo illisible']
    }
    this.timer = setInterval(() => void this.check(), 300000)
    void this.check()
  }
  stop() {
    this.revision++
    clearInterval(this.timer)
  }
  list(save?: Rule[]) {
    if (save) {
      this.db.setSetting('meteo.rules', JSON.stringify(save))
      for (const id of this.active)
        if (
          !save.some(
            (r) =>
              r.id === id &&
              r.enabled &&
              JSON.stringify(r) === JSON.stringify(this.rules.find((old) => old.id === id))
          )
        )
          this.active.delete(id)
      this.db.setSetting('meteo.active', JSON.stringify([...this.active]))
      this.rules = save
      this.revision++
      void this.check()
    }
    return { rules: this.rules, events: this.events }
  }
  private log(text: string) {
    this.events = [new Date().toLocaleString('fr-FR') + ' · ' + text, ...this.events].slice(0, 120)
    this.db.setSetting('meteo.events', JSON.stringify(this.events))
  }
  private async check() {
    const rev = this.revision
    for (const rule of this.rules) {
      if (!rule.enabled) continue
      try {
        const w = await forecast(rule.place)
        if (this.revision !== rev) return
        const hit = evaluate(rule, w)
        if (hit === undefined || hit === this.active.has(rule.id)) continue
        if (hit) this.active.add(rule.id)
        else this.active.delete(rule.id)
        this.db.setSetting('meteo.active', JSON.stringify([...this.active]))
        const message =
          rule.place.name +
          ' · ' +
          variables[rule.key][0] +
          (rule.below ? ' ≤ ' : ' ≥ ') +
          rule.threshold +
          variables[rule.key][1]
        if (!hit) {
          this.log('Fin · ' + message)
          continue
        }
        if (rule.action === 'Windows') {
          if (!Notification.isSupported()) throw Error('Notifications indisponibles')
          new Notification({ title: 'NEXUS Weather', body: message }).show()
        }
        if (rule.action === 'Govee')
          await this.links.run({ op: 'light', id: rule.target, value: rule.color })
        if (this.revision === rev) this.log(rule.action + ' · ' + message)
      } catch (e) {
        if (this.revision !== rev) return
        this.log(rule.place.name + ' · ' + String(e).slice(0, 150))
      }
    }
  }
}
