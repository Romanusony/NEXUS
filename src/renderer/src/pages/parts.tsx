import { useState } from 'react'
import { PageHeader } from '../components/page-header'
import { useLocal } from '../lib/studio'
const catalog = [
  [
    'Résistance',
    'CRCW0805-IF',
    'Résistance CMS à couche épaisse · 0805',
    '─[ R ]─',
    'https://www.vishay.com/docs/20024/dcrcwife3.pdf'
  ],
  [
    'Condensateur',
    'GRM188R71H104KA93',
    'Céramique 100 nF · X7R · 50 V',
    '─┤ ├─',
    'https://ds.murata.com/simsurfing/mlcc.html?partnumbers=%5B%22GRM188R71H104KA93%22%5D'
  ],
  [
    'LED',
    'WP7113ID',
    'Voyant traversant 5 mm · prévoir une limitation de courant',
    'A ─▷│─ K ↗',
    'https://www.kingbrightusa.com/images/catalog/SPEC/WP7113ID.pdf'
  ],
  [
    'Diode',
    '1N4148',
    'Diode de commutation rapide · repère côté cathode',
    'A ─▷│─ K',
    'https://www.diodes.com/datasheet/download/1N4148.pdf'
  ],
  [
    'Transistor',
    '2N3904',
    'NPN · amplification et commutation · VCEO max 40 V, IC max 200 mA',
    'TO-92 · 1 E / 2 B / 3 C',
    'https://www.onsemi.com/download/data-sheet/pdf/2n3904-d.pdf'
  ],
  [
    'Capteur',
    'BME280',
    'Humidité, température et pression · VDD 1,71 à 3,6 V',
    'I²C / SPI · SCK, SDI, SDO, CSB',
    'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf'
  ],
  [
    'Microcontrôleur',
    'ATmega328P',
    'AVR 8 bits · 32 Ko de mémoire flash',
    'Ports B, C et D · ADC / PWM',
    'https://www.microchip.com/en-us/product/ATMEGA328P'
  ],
  [
    'Régulateur',
    'LM7805',
    'Régulateur linéaire · sortie 5 V · jusqu’à 1,5 A selon dissipation',
    'TO-220 · IN / GND / OUT',
    'https://www.ti.com/lit/ds/symlink/lm7800.pdf'
  ],
  [
    'Module',
    'ESP32-WROOM-32E',
    'Wi-Fi et Bluetooth · 3,0 à 3,6 V',
    '3V3 / EN / GPIO / GND',
    'https://documentation.espressif.com/esp32-wroom-32e_esp32-wroom-32ue_datasheet_en.pdf'
  ]
]
export default function Parts() {
  const [custom, set] = useLocal<string[][]>('parts', []),
    [fav, star] = useLocal<string[]>('favparts', []),
    [query, search] = useState(''),
    [only, toggle] = useState(false),
    [error, fail] = useState('')
  const all = [...custom, ...catalog]
  const list = all.filter(
    (a) => (!only || fav.includes(a[1])) && a.join(' ').toLowerCase().includes(query.toLowerCase())
  )
  return (
    <section className="lab">
      <PageHeader
        title="Composants"
        description="Vérifiez la variante, le boîtier et les conditions de fonctionnement sur la fiche du fabricant."
      />
      <div className="tools">
        <input
          type="search"
          placeholder="Référence ou caractéristique"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={only} onChange={() => toggle(!only)} />
          Favoris
        </label>
        {list.length} références
      </div>
      <details>
        <summary>Ajouter un composant</summary>
        <form
          className="tools"
          onSubmit={(e) => {
            e.preventDefault()
            const data = Array.from(new FormData(e.currentTarget).values(), (v) => String(v).trim())
            if (!data[1] || all.some((a) => a[1].toLowerCase() === data[1].toLowerCase()))
              return fail('Référence vide ou déjà utilisée.')
            set([data, ...custom])
            fail('')
            toggle(false)
            search('')
            e.currentTarget.reset()
          }}
        >
          {['Famille', 'Référence', 'Description, tension, courant', 'Brochage', 'Fiche HTTPS'].map(
            (l, i) => (
              <input
                key={l}
                required={i < 3}
                name={l}
                placeholder={l}
                maxLength={500}
                type={i === 4 ? 'url' : 'text'}
                pattern={i === 4 ? 'https://.+' : undefined}
              />
            )
          )}
          <button>Ajouter</button>
          {error}
        </form>
      </details>
      <div className="tiles">
        {list.map(([type, ref, desc, pins, url]) => (
          <article key={ref}>
            <div className="tools">
              <b className="mr-auto text-accent">{type}</b>
              <button
                aria-label={'Favori ' + ref}
                onClick={() =>
                  star(fav.includes(ref) ? fav.filter((x) => x !== ref) : [...fav, ref])
                }
              >
                {fav.includes(ref) ? '★' : '☆'}
              </button>
            </div>
            <h2>{ref}</h2>
            <p>{desc}</p>
            <pre className="my-3 whitespace-pre-wrap">{pins}</pre>
            {url?.startsWith('https://') && (
              <a target="_blank" rel="noreferrer" href={url}>
                Fiche technique ↗
              </a>
            )}
            {custom.some((a) => a[1] === ref) && (
              <button
                onClick={() => {
                  set(custom.filter((a) => a[1] !== ref))
                  star(fav.filter((x) => x !== ref))
                }}
              >
                Retirer
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
