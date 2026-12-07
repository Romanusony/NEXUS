/*
  Cadre photo connecté - ESP32-S3 + ST7796 3,5" (480x320) + carte SD + 4 boutons
  FICHIER UNIQUE (navigation par boutons physiques, sans tactile).
  Bibliothèques à installer : LovyanGFX, JPEGDEC, PNGdec, PubSubClient, ArduinoJson.
  (SD, SPI, WiFi, WebServer, Preferences : fournis avec le core ESP32)
  Copie NEXUS dérivée du sketch fourni. L'intégration MQTT reste à compiler et tester sur la carte.
*/
#define LGFX_USE_V1
#include <Arduino.h>
#include <SPI.h>
#include <SD.h>
#include <FS.h>
#include <WiFi.h>
#include <WiFiClient.h>
#include <WebServer.h>
#include <Preferences.h>
#include <vector>
#include <algorithm>
#include <LovyanGFX.hpp>
#include <JPEGDEC.h>
#include <PNGdec.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// ======================================================================
// Config.h
// ======================================================================
// Config.h - constantes globales du cadre photo (boutons uniquement, sans tactile)

// ===== Brochage fourni (non modifié) =====
// Bus 1 : écran ST7796 sur SPI2 (FSPI)
#define ECRAN_SCL 8  // SCK
#define ECRAN_SDA 9  // MOSI
#define ECRAN_RST 10
#define ECRAN_DC 11
#define ECRAN_CS 12
#define ECRAN_BL 13    // rétroéclairage (PWM)
#define ECRAN_SDAO 14  // MISO du module : NON utilisé (lecture de l'écran inutile)

// Bus 2 : carte SD sur SPI3 (HSPI)
#define SD_SCK 18
#define SD_MOSI 17
#define SD_MISO 16
#define SD_CS 15

// Boutons (entre la broche et GND, pull-up interne)
#define BTN_PLAY_STOP 4
#define BTN_SUIVANT 5
#define BTN_PRECEDENT 6
#define BTN_MODE 7

// ===== Écran =====
constexpr int SCREEN_W = 480;
constexpr int SCREEN_H = 320;
#define LCD_ROTATION 1       // 1 = paysage 480x320 ; essayer 3 si l'image est à l'envers
#define LCD_INVERT false     // mettre true si les couleurs sont inversées
#define LCD_RGB_ORDER false  // mettre true si rouge et bleu sont échangés
#define IMG_SWAP_BYTES true  // couleurs de photos fausses : essayer false

// ===== Comportement =====
constexpr uint32_t DEBOUNCE_MS = 30;
constexpr uint32_t LONG_PRESS_MS = 800;     // appui long (configurable ici)
constexpr uint32_t MODE_OVERLAY_MS = 2000;  // indication de mode : 2 s
constexpr uint32_t MESSAGE_MS = 2500;       // messages : jamais bloquants
constexpr uint32_t RETRY_MS = 4000;         // nouvelle tentative SD / liste vide
constexpr uint16_t DELAYS_S[] = { 3, 5, 10, 15, 30, 60 };
constexpr uint8_t DELAY_COUNT = sizeof(DELAYS_S) / sizeof(DELAYS_S[0]);

// ===== Fichiers / Wi-Fi =====
#define PHOTO_DIR "/photos"
#define TMP_UPLOAD "/upload.tmp"
constexpr size_t MAX_PHOTOS = 1500;
constexpr size_t MAX_UPLOAD_BYTES = 1500UL * 1024UL;  // 1,5 Mo par image envoyée
#define NEXUS_PHOTO_UPLOAD_TMP "/upload.mqtt.tmp"
constexpr size_t NEXUS_PHOTO_CHUNK_BYTES = 768;
#define AP_SSID "ESP32-Diaporama"
#define AP_PASS "12345678"

// ===== Connexion au Wi-Fi de la maison et à NEXUS =====
// Les identifiants réels vivent dans secrets.h, ignoré par Git.
// Copie secrets.example.h vers secrets.h et renseigne tes valeurs locales.
// Le compte MQTT est partagé : recopie l’utilisateur et le mot de passe affichés
// dans NEXUS → Diagnostics → Compte MQTT partagé des ESP32.
// Seul FRAME_DEVICE_ID doit être unique pour chaque appareil.
#if __has_include("secrets.h")
#include "secrets.h"
#endif

#ifndef FRAME_WIFI_SSID
#define FRAME_WIFI_SSID "REMPLACE_PAR_LE_NOM_DU_WIFI"
#endif
#ifndef FRAME_WIFI_PASSWORD
#define FRAME_WIFI_PASSWORD "REMPLACE_PAR_LE_MOT_DE_PASSE_WIFI"
#endif
#ifndef FRAME_MQTT_HOST
#define FRAME_MQTT_HOST "192.168.1.100" // IP locale du PC NEXUS, pas localhost
#endif
#ifndef FRAME_MQTT_PORT
#define FRAME_MQTT_PORT 1884
#endif
#ifndef FRAME_DEVICE_ID
#define FRAME_DEVICE_ID "cadre-photo-01"
#endif
#ifndef FRAME_MQTT_USERNAME
#define FRAME_MQTT_USERNAME "REMPLACE_PAR_L_UTILISATEUR_PARTAGE"
#endif
#ifndef FRAME_MQTT_PASSWORD
#define FRAME_MQTT_PASSWORD "REMPLACE_PAR_LE_MOT_DE_PASSE_PARTAGE"
#endif
// Obligatoire : le clientId MQTT doit être identique à FRAME_DEVICE_ID
// pour que les ACL du broker autorisent les topics de cet appareil.
#ifndef FRAME_MQTT_CLIENT_ID
#define FRAME_MQTT_CLIENT_ID FRAME_DEVICE_ID
#endif

// ======================================================================
// SettingsManager.h
// ======================================================================
// SettingsManager.h - réglages persistants (Preferences / NVS)

class SettingsManager {
public:
  uint8_t brightness = 70;  // 10..100 %
  uint8_t delayIdx = 1;     // index dans DELAYS_S
  bool scrollMode = true;   // true = défilement, false = statique

  void load();
  void save();
  uint32_t delayMs() const {
    return (uint32_t)DELAYS_S[delayIdx] * 1000UL;
  }
private:
  Preferences _p;
};
extern SettingsManager settings;


// ======================================================================
// ButtonManager.h
// ======================================================================
// ButtonManager.h - 4 boutons, anti-rebond non bloquant, appui court / long

enum BtnId : uint8_t { B_PLAY = 0,
                       B_NEXT,
                       B_PREV,
                       B_MODE,
                       B_COUNT };
enum BtnType : uint8_t { EV_SHORT,
                         EV_LONG };
struct BtnEvent {
  BtnId id;
  BtnType type;
};

class ButtonManager {
public:
  void begin();
  bool poll(BtnEvent& ev);  // à appeler à chaque tour de loop() ; 1 événement max par appel
private:
  struct State {
    uint8_t pin;
    bool stable;  // état stable (true = appuyé)
    bool lastRaw;
    bool longFired;
    uint32_t tChange;
    uint32_t tPress;
  };
  State _s[B_COUNT];
};
extern ButtonManager buttons;


// ======================================================================
// DisplayManager.h
// ======================================================================
// DisplayManager.h - écran ST7796 via LovyanGFX + rétroéclairage PWM

class LGFX : public lgfx::LGFX_Device {
  lgfx::Panel_ST7796 _panel;
  lgfx::Bus_SPI _bus;
  lgfx::Light_PWM _light;
public:
  LGFX() {
    {
      auto c = _bus.config();
      c.spi_host = SPI2_HOST;  // = FSPI sur ESP32-S3 (la SD utilise SPI3)
      c.spi_mode = 0;
      c.freq_write = 40000000;
      c.freq_read = 16000000;
      c.spi_3wire = false;
      c.use_lock = true;
      c.dma_channel = SPI_DMA_CH_AUTO;
      c.pin_sclk = ECRAN_SCL;
      c.pin_mosi = ECRAN_SDA;
      c.pin_miso = -1;  // SDAO non utilisé
      c.pin_dc = ECRAN_DC;
      _bus.config(c);
      _panel.setBus(&_bus);
    }
    {
      auto c = _panel.config();
      c.pin_cs = ECRAN_CS;
      c.pin_rst = ECRAN_RST;
      c.pin_busy = -1;
      c.panel_width = 320;  // orientation native portrait
      c.panel_height = 480;
      c.offset_x = 0;
      c.offset_y = 0;
      c.offset_rotation = 0;
      c.readable = false;
      c.invert = LCD_INVERT;
      c.rgb_order = LCD_RGB_ORDER;
      c.dlen_16bit = false;
      c.bus_shared = false;
      _panel.config(c);
    }
    {
      auto c = _light.config();
      c.pin_bl = ECRAN_BL;
      c.invert = false;
      c.freq = 5000;
      c.pwm_channel = 7;
      _light.config(c);
      _panel.setLight(&_light);
    }
    setPanel(&_panel);
  }
};

// Couleurs RGB565
constexpr uint16_t C_BG = 0x0841;
constexpr uint16_t C_BTN = 0x2124;
constexpr uint16_t C_SEL = 0x021F;
constexpr uint16_t C_EDIT = 0xFBE0;
constexpr uint16_t C_TXT = 0xFFFF;
constexpr uint16_t C_DIM = 0xAD55;
constexpr uint16_t C_ERR = 0xF800;
constexpr uint16_t C_OK = 0x07E0;
constexpr uint16_t C_OVL = 0x0010;

class DisplayManager {
public:
  LGFX gfx;
  void begin();
  void setBacklight(uint8_t percent);  // 10..100 %
  void fullScreenMessage(const String& title, const String& l1, const String& l2, uint16_t color);
  void hintBar(const String& text);
};
extern DisplayManager display;


// ======================================================================
// SDManager.h
// ======================================================================
// SDManager.h - carte SD sur son propre bus SPI3 (HSPI) + liste des photos

class SDManager {
public:
  SDManager()
    : _spi(HSPI) {}
  bool begin();  // (ré)initialise la carte, crée /photos, scanne
  bool ok() const {
    return _ok;
  }
  bool rescan();  // relit /photos (tri alphabétique stable)
  int count() const {
    return (int)_files.size();
  }
  String name(int i) const;
  String path(int i) const;
  bool isPng(int i) const;
  bool removeAt(int i);
  String nextFreeName() const;  // IMG_0001.jpg ... (jamais d'écrasement)
private:
  SPIClass _spi;
  bool _ok = false;
  std::vector<String> _files;
};
extern SDManager sdm;


// ======================================================================
// PhotoManager.h
// ======================================================================
// PhotoManager.h - index courant + décodage JPEG (JPEGDEC) / PNG (PNGdec) par blocs

enum DrawResult { DR_OK,
                  DR_ERR_OPEN,
                  DR_ERR_DECODE,
                  DR_ERR_TOO_BIG };

class PhotoManager {
public:
  int index() const {
    return _i;
  }
  void setIndex(int i);
  void next();
  void prev();
  void clamp();  // ramène l'index dans [0, count-1]

  // Dessine la photo i, centrée et sans déformation, dans la boîte (bx,by,bw,bh).
  DrawResult drawPhoto(int i, int bx, int by, int bw, int bh);
  DrawResult drawCurrent() {
    return drawPhoto(_i, 0, 0, SCREEN_W, SCREEN_H);
  }
  // Redessine seulement une zone (efface l'indication de mode sans toucher au reste).
  DrawResult redrawRegion(int x, int y, int w, int h);
private:
  int _i = 0;
  DrawResult render(int i, int bx, int by, int bw, int bh, int cx, int cy, int cw, int ch);
};
extern PhotoManager photos;


// ======================================================================
// WebPage.h
// ======================================================================
// WebPage.h - page web autonome (aucun CDN) : sélection, recadrage 3:2, envoi

const char INDEX_HTML[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cadre photo connecté</title>
<style>
body{font-family:-apple-system,Helvetica,Arial,sans-serif;background:#111;color:#eee;margin:0 auto;padding:16px;max-width:560px}
h1{font-size:22px;margin:0 0 8px}
.btn,button{display:inline-block;background:#2d7ff9;color:#fff;border:0;border-radius:10px;padding:12px 18px;font-size:16px;margin:6px 6px 6px 0}
button.sec{background:#444}
button:disabled{opacity:.4}
canvas{background:#000;border-radius:8px;touch-action:none;display:block}
input[type=range]{width:100%}
#bar{height:10px;background:#333;border-radius:5px;overflow:hidden;margin:8px 0}
#barin{height:100%;width:0;background:#3c3}
#log{font-size:14px;line-height:1.6;margin-top:10px}
.ok{color:#6d6}.ko{color:#f66}.dim{color:#999;font-size:13px}
#file{display:none}
</style></head><body>
<h1>Cadre photo connecté</h1>
<div id="pick">
  <p class="dim">Formats acceptés : JPEG, PNG (selon votre navigateur). L'image est recadrée au format 3:2 puis convertie en JPEG 480×320 avant l'envoi.</p>
  <label class="btn" for="file">Choisir des photos</label>
  <input id="file" type="file" accept="image/*" multiple>
</div>
<div id="editor" style="display:none">
  <div id="info" class="dim"></div>
  <canvas id="cv"></canvas>
  <p class="dim">Glissez pour déplacer le cadre, utilisez le curseur pour sa taille.</p>
  <input id="zoom" type="range" min="25" max="100" value="100">
  <p class="dim">Résultat :</p>
  <canvas id="pv" width="240" height="160"></canvas>
  <div id="bar"><div id="barin"></div></div>
  <button id="send">Envoyer</button><button id="skip" class="sec">Ignorer</button>
</div>
<div id="log"></div>
<script>
const OW=480,OH=320,$=id=>document.getElementById(id);
let files=[],fi=0,img=null,ds=1,maxW=0,crop={cx:0,cy:0,w:0},drag=null,sent=0;
const cv=$('cv'),ctx=cv.getContext('2d'),pv=$('pv'),pctx=pv.getContext('2d');
function log(m,c){const d=document.createElement('div');d.className=c||'';d.textContent=m;$('log').prepend(d);}
$('file').addEventListener('change',e=>{files=Array.from(e.target.files);fi=0;sent=0;if(files.length)loadFile();});
function loadFile(){
  const f=files[fi];
  $('info').textContent='Photo '+(fi+1)+' / '+files.length+' : '+f.name;
  const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{img=im;URL.revokeObjectURL(u);setup();};
  im.onerror=()=>{URL.revokeObjectURL(u);log('Format non lisible : '+f.name,'ko');nextFile();};
  im.src=u;
}
function setup(){
  const nw=img.naturalWidth,nh=img.naturalHeight;
  maxW=Math.min(nw,nh*OW/OH);crop.w=maxW;crop.cx=nw/2;crop.cy=nh/2;
  $('zoom').value=100;$('barin').style.width='0';
  const cw=Math.min(520,window.innerWidth-32);
  ds=Math.min(cw/nw,420/nh);
  cv.width=Math.round(nw*ds);cv.height=Math.round(nh*ds);cv.style.width=cv.width+'px';
  $('editor').style.display='block';$('pick').style.display='none';
  draw();
}
function clampCrop(){
  const nw=img.naturalWidth,nh=img.naturalHeight;
  crop.w=Math.max(Math.min(maxW,crop.w),Math.min(maxW,120));
  const h=crop.w*OH/OW;
  crop.cx=Math.min(Math.max(crop.cx,crop.w/2),nw-crop.w/2);
  crop.cy=Math.min(Math.max(crop.cy,h/2),nh-h/2);
}
function rect(){const h=crop.w*OH/OW;return{x:crop.cx-crop.w/2,y:crop.cy-h/2,w:crop.w,h:h};}
function draw(){
  clampCrop();
  ctx.drawImage(img,0,0,cv.width,cv.height);
  const r=rect(),x=r.x*ds,y=r.y*ds,w=r.w*ds,h=r.h*ds;
  ctx.fillStyle='rgba(0,0,0,.55)';
  ctx.fillRect(0,0,cv.width,y);ctx.fillRect(0,y+h,cv.width,cv.height-y-h);
  ctx.fillRect(0,y,x,h);ctx.fillRect(x+w,y,cv.width-x-w,h);
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
  pctx.drawImage(img,r.x,r.y,r.w,r.h,0,0,pv.width,pv.height);
}
cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',e=>{
  if(!drag)return;
  const k=cv.width/cv.getBoundingClientRect().width/ds;
  crop.cx+=(e.clientX-drag.x)*k;crop.cy+=(e.clientY-drag.y)*k;
  drag={x:e.clientX,y:e.clientY};draw();
});
cv.addEventListener('pointerup',()=>drag=null);
cv.addEventListener('pointercancel',()=>drag=null);
$('zoom').addEventListener('input',e=>{crop.w=maxW*e.target.value/100;draw();});
function busy(b){$('send').disabled=b;$('skip').disabled=b;}
$('skip').onclick=()=>nextFile();
$('send').onclick=()=>{
  const r=rect(),c=document.createElement('canvas');c.width=OW;c.height=OH;
  const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,OW,OH);
  g.drawImage(img,r.x,r.y,r.w,r.h,0,0,OW,OH);
  busy(true);$('barin').style.width='0';
  c.toBlob(b=>{if(!b){busy(false);log('Conversion impossible','ko');return;}upload(b);},'image/jpeg',0.9);
};
function upload(b){
  const x=new XMLHttpRequest();x.open('POST','/upload');x.timeout=120000;
  x.upload.onprogress=e=>{if(e.lengthComputable)$('barin').style.width=Math.round(e.loaded*100/e.total)+'%';};
  x.onload=()=>{busy(false);
    if(x.status===200){sent++;log('Envoyée : '+x.responseText,'ok');nextFile();}
    else log('Échec : '+(x.responseText||x.status)+' (réessayez ou ignorez)','ko');};
  x.onerror=x.ontimeout=()=>{busy(false);log('Transfert interrompu (connexion perdue). Réessayez.','ko');};
  const fd=new FormData();fd.append('file',b,'photo.jpg');x.send(fd);
}
function nextFile(){
  fi++;
  if(fi<files.length){loadFile();return;}
  $('editor').style.display='none';$('pick').style.display='block';$('file').value='';
  log('Terminé : '+sent+' photo(s) envoyée(s). Vous pouvez en choisir d\'autres.','ok');
}
</script></body></html>)rawliteral";


// ======================================================================
// WebServerManager.h
// ======================================================================
// WebServerManager.h - point d'accès Wi-Fi + serveur HTTP + réception des images sur SD

class WebServerManager {
public:
  bool begin(IPAddress& ip);  // démarre AP + serveur
  void end();                 // arrête proprement tout
  void handle();              // à appeler dans loop() pendant le transfert
  bool active() const {
    return _srv != nullptr;
  }
  uint16_t uploaded() const {
    return _uploaded;
  }
  bool dirty() const {
    return _dirty;
  }
  void resetCounters() {
    _uploaded = 0;
    _dirty = false;
  }
private:
  void onUpload();
  void failUpload(const char* msg);
  WebServer* _srv = nullptr;
  File _up;
  bool _upFailed = false, _upOk = false, _upOpen = false;
  String _upMsg;
  size_t _upBytes = 0;
  uint16_t _uploaded = 0;
  bool _dirty = false;
};
extern WebServerManager web;

// Connexion NEXUS : le cadre garde son AP de transfert photo et rejoint aussi
// le réseau local en mode AP+STA.
WiFiClient nexusNetwork;
PubSubClient nexusMqtt(nexusNetwork);
File nexusPhotoUpload;
String nexusTopicPrefix;
String nexusPhotoUploadId;
size_t nexusPhotoUploadExpectedBytes = 0;
size_t nexusPhotoUploadReceivedBytes = 0;
uint32_t nexusPhotoUploadExpectedChunks = 0;
uint32_t nexusPhotoUploadNextChunk = 0;
bool nexusPhotoUploadFailed = false;
uint32_t nexusLastWifiAttempt = 0;
uint32_t nexusLastMqttAttempt = 0;
uint32_t nexusLastTelemetry = 0;
uint32_t nexusSequence = 0;
uint32_t nexusRestartAt = 0;
bool nexusRestartPending = false;
void nexusMqttBegin();
void nexusMqttUpdate();


// ======================================================================
// MenuManager.h
// ======================================================================
// MenuManager.h - machine à états : cadre, menus, transfert, gestion, réglages

class MenuManager {
public:
  void begin();
  void update();  // appelé à chaque tour de loop()
  bool remoteNextPhoto();
  bool remotePreviousPhoto();
  bool remoteSetBrightness(uint8_t percent);
  bool remoteSetSlideInterval(uint16_t seconds);
  void remoteSetSlideshow(bool enabled);
  void remotePhotoLibraryChanged();
private:
  enum State : uint8_t { ST_FRAME,
                         ST_MENU,
                         ST_TRANSFER,
                         ST_MANAGE,
                         ST_CONFIRM,
                         ST_SETTINGS,
                         ST_MESSAGE };
  enum Problem : uint8_t { P_NONE,
                           P_SD,
                           P_EMPTY,
                           P_IMAGE };

  State _st = ST_FRAME, _afterMsg = ST_MENU;
  Problem _problem = P_NONE;
  bool _scroll = true, _paused = false, _editing = false;
  uint32_t _lastChange = 0, _overlayUntil = 0, _msgUntil = 0, _lastRetry = 0;
  int _msel = 0, _mIdx = 0, _ssel = 0;
  uint8_t _bkBri = 70, _bkDly = 1;
  uint16_t _lastCount = 0xFFFF;
  String _ip;

  void onButton(const BtnEvent& e);
  void enter(State s);
  void showMessage(const String& t, const String& l, uint16_t col, State next);

  // cadre
  void showCurrent();
  void drawProblem(Problem p, const String& t, const String& l1, const String& l2);
  void updateFrame(uint32_t now);
  void frameButton(const BtnEvent& e);
  void showOverlay(const String& text);
  void clearOverlay();
  // menu principal
  void enterMenu();
  void drawMenu();
  void drawMenuItem(int i);
  void menuButton(const BtnEvent& e);
  // transfert
  void enterTransfer();
  void drawTransfer();
  void drawTransferCount();
  void leaveTransfer();
  // gestion des images
  void enterManage();
  void drawManage(bool full);
  void manageButton(const BtnEvent& e);
  void drawConfirm();
  void confirmButton(const BtnEvent& e);
  void doDelete();
  // réglages
  void drawSettings();
  void drawSettingsRow(int i);
  void settingsButton(const BtnEvent& e);
};
extern MenuManager ui;


// ======================================================================
// SettingsManager.cpp
// ======================================================================

SettingsManager settings;

void SettingsManager::load() {
  if (!_p.begin("frame", false)) return;  // valeurs par défaut conservées
  brightness = _p.getUChar("bri", 70);
  delayIdx = _p.getUChar("dly", 1);
  scrollMode = _p.getBool("scr", true);
  _p.end();
  // validation : données corrompues -> valeurs par défaut
  if (brightness < 10 || brightness > 100) brightness = 70;
  if (delayIdx >= DELAY_COUNT) delayIdx = 1;
}

void SettingsManager::save() {
  if (!_p.begin("frame", false)) return;
  _p.putUChar("bri", brightness);
  _p.putUChar("dly", delayIdx);
  _p.putBool("scr", scrollMode);
  _p.end();
}


// ======================================================================
// ButtonManager.cpp
// ======================================================================

ButtonManager buttons;

void ButtonManager::begin() {
  const uint8_t pins[B_COUNT] = { BTN_PLAY_STOP, BTN_SUIVANT, BTN_PRECEDENT, BTN_MODE };
  for (uint8_t i = 0; i < B_COUNT; i++) {
    pinMode(pins[i], INPUT_PULLUP);
    _s[i] = { pins[i], false, false, false, 0, 0 };
  }
}

bool ButtonManager::poll(BtnEvent& ev) {
  uint32_t now = millis();
  for (uint8_t i = 0; i < B_COUNT; i++) {
    State& s = _s[i];
    bool raw = (digitalRead(s.pin) == LOW);
    if (raw != s.lastRaw) {
      s.lastRaw = raw;
      s.tChange = now;
    }

    // changement d'état stable après anti-rebond
    if (raw != s.stable && (now - s.tChange) >= DEBOUNCE_MS) {
      s.stable = raw;
      if (s.stable) {  // appui
        s.tPress = now;
        s.longFired = false;
      } else if (!s.longFired) {  // relâchement sans appui long -> appui court
        ev = { (BtnId)i, EV_SHORT };
        return true;
      }
    }
    // appui long : déclenché UNE fois pendant le maintien (pas d'appui court au relâchement)
    if (s.stable && !s.longFired && (now - s.tPress) >= LONG_PRESS_MS) {
      s.longFired = true;
      ev = { (BtnId)i, EV_LONG };
      return true;
    }
  }
  return false;
}


// ======================================================================
// DisplayManager.cpp
// ======================================================================

DisplayManager display;

void DisplayManager::begin() {
  gfx.init();
  gfx.setRotation(LCD_ROTATION);
  gfx.fillScreen(TFT_BLACK);
  gfx.setSwapBytes(IMG_SWAP_BYTES);  // ordre des octets RGB565 des images décodées
  gfx.setBrightness(0);
}

void DisplayManager::setBacklight(uint8_t percent) {
  percent = constrain(percent, 10, 100);
  gfx.setBrightness((uint16_t)percent * 255 / 100);
}

void DisplayManager::fullScreenMessage(const String& title, const String& l1, const String& l2, uint16_t color) {
  gfx.fillScreen(C_BG);
  gfx.setTextDatum(textdatum_t::middle_center);
  gfx.setFont(&fonts::lgfxJapanGothic_28);
  gfx.setTextColor(color, C_BG);
  gfx.drawString(title, SCREEN_W / 2, 100);
  gfx.setFont(&fonts::lgfxJapanGothic_20);
  gfx.setTextColor(C_TXT, C_BG);
  if (l1.length()) gfx.drawString(l1, SCREEN_W / 2, 160);
  if (l2.length()) gfx.drawString(l2, SCREEN_W / 2, 195);
}

void DisplayManager::hintBar(const String& text) {
  gfx.fillRect(0, 294, SCREEN_W, 26, C_BTN);
  gfx.setTextDatum(textdatum_t::middle_center);
  gfx.setFont(&fonts::lgfxJapanGothic_16);
  gfx.setTextColor(C_DIM, C_BTN);
  gfx.drawString(text, SCREEN_W / 2, 307);
}


// ======================================================================
// SDManager.cpp
// ======================================================================

SDManager sdm;

static bool validExt(const String& n) {
  String l = n;
  l.toLowerCase();
  return l.endsWith(".jpg") || l.endsWith(".jpeg") || l.endsWith(".png");
}

bool SDManager::begin() {
  if (_ok) {
    SD.end();
    _ok = false;
  }
  _files.clear();
  _spi.begin(SD_SCK, SD_MISO, SD_MOSI, SD_CS);
  if (!SD.begin(SD_CS, _spi, 20000000)) return false;
  if (SD.cardType() == CARD_NONE) {
    SD.end();
    return false;
  }
  if (!SD.exists(PHOTO_DIR) && !SD.mkdir(PHOTO_DIR)) {
    SD.end();
    return false;
  }
  SD.remove(TMP_UPLOAD);  // reste d'un transfert interrompu
  _ok = true;
  rescan();
  return true;
}

bool SDManager::rescan() {
  _files.clear();
  if (!_ok) return false;
  File dir = SD.open(PHOTO_DIR);
  if (!dir || !dir.isDirectory()) {
    if (dir) dir.close();
    return false;
  }
  File f = dir.openNextFile();
  while (f) {
    if (!f.isDirectory()) {
      String n = f.name();
      int s = n.lastIndexOf('/');
      if (s >= 0) n = n.substring(s + 1);
      // ignore fichiers cachés (._xxx de macOS) et formats non gérés
      if (n.length() && n[0] != '.' && validExt(n) && _files.size() < MAX_PHOTOS) _files.push_back(n);
    }
    f.close();
    f = dir.openNextFile();
  }
  dir.close();
  std::sort(_files.begin(), _files.end(), [](const String& a, const String& b) {
    return a.compareTo(b) < 0;
  });
  return true;
}

String SDManager::name(int i) const {
  return (i >= 0 && i < count()) ? _files[i] : String("");
}
String SDManager::path(int i) const {
  return String(PHOTO_DIR) + "/" + name(i);
}

bool SDManager::isPng(int i) const {
  String l = name(i);
  l.toLowerCase();
  return l.endsWith(".png");
}

bool SDManager::removeAt(int i) {
  if (!_ok || i < 0 || i >= count()) return false;
  if (!SD.remove(path(i))) return false;
  _files.erase(_files.begin() + i);
  return true;
}

String SDManager::nextFreeName() const {
  char buf[24];
  for (uint16_t n = 1; n < 10000; n++) {
    snprintf(buf, sizeof(buf), "IMG_%04u.jpg", n);
    if (!SD.exists(String(PHOTO_DIR) + "/" + buf)) return String(buf);
  }
  return String("");
}


// ======================================================================
// PhotoManager.cpp
// ======================================================================

PhotoManager photos;

// Décodeurs en variables globales : pas d'allocation répétée -> pas de fragmentation du tas
static JPEGDEC jpeg;
static PNG png;
static File g_file;
static int gOx = 0, gOy = 0;  // coin haut-gauche de l'image à l'écran

// ---------- callbacks fichier (communs JPEG / PNG) ----------
static void* fOpen(const char* fn, int32_t* size) {
  g_file = SD.open(fn, FILE_READ);
  if (!g_file) return nullptr;
  *size = g_file.size();
  return &g_file;
}
static void fClose(void*) {
  if (g_file) g_file.close();
}
static int32_t jRead(JPEGFILE*, uint8_t* b, int32_t l) {
  return g_file ? g_file.read(b, l) : 0;
}
static int32_t jSeek(JPEGFILE*, int32_t p) {
  return g_file ? g_file.seek(p) : 0;
}
static int32_t pRead(PNGFILE*, uint8_t* b, int32_t l) {
  return g_file ? g_file.read(b, l) : 0;
}
static int32_t pSeek(PNGFILE*, int32_t p) {
  return g_file ? g_file.seek(p) : 0;
}

// ---------- callbacks de dessin ----------
// Le clipping est assuré par setClipRect() de LovyanGFX.
static int jDraw(JPEGDRAW* d) {
  display.gfx.pushImage(gOx + d->x, gOy + d->y, d->iWidth, d->iHeight, d->pPixels);
  return 1;
}
static int pDraw(PNGDRAW* d) {
  static uint16_t line[SCREEN_W];  // largeur PNG limitée à la boîte (<= 480)
  png.getLineAsRGB565(d, line, PNG_RGB565_LITTLE_ENDIAN, 0x00000000);
  display.gfx.pushImage(gOx, gOy + d->y, d->iWidth, 1, line);
  return 1;  // PNGdec (version récente) attend un callback qui renvoie int
}

// Remplit uniquement les marges autour de l'image (évite un flash noir plein écran)
static void fillMargins(int bx, int by, int bw, int bh, int ix, int iy, int iw, int ih) {
  auto& g = display.gfx;
  int top = iy - by, bottom = (by + bh) - (iy + ih);
  int left = ix - bx, right = (bx + bw) - (ix + iw);
  if (top > 0) g.fillRect(bx, by, bw, top, TFT_BLACK);
  if (bottom > 0) g.fillRect(bx, iy + ih, bw, bottom, TFT_BLACK);
  if (left > 0) g.fillRect(bx, iy, left, ih, TFT_BLACK);
  if (right > 0) g.fillRect(ix + iw, iy, right, ih, TFT_BLACK);
}

void PhotoManager::clamp() {
  int n = sdm.count();
  if (n <= 0) {
    _i = 0;
    return;
  }
  if (_i >= n) _i = n - 1;
  if (_i < 0) _i = 0;
}
void PhotoManager::setIndex(int i) {
  _i = i;
  clamp();
}
void PhotoManager::next() {
  int n = sdm.count();
  if (n > 0) _i = (_i + 1) % n;
}
void PhotoManager::prev() {
  int n = sdm.count();
  if (n > 0) _i = (_i + n - 1) % n;
}

DrawResult PhotoManager::render(int i, int bx, int by, int bw, int bh, int cx, int cy, int cw, int ch) {
  if (i < 0 || i >= sdm.count()) return DR_ERR_OPEN;
  String path = sdm.path(i);
  bool isPng = sdm.isPng(i);
  auto& g = display.gfx;
  DrawResult res = DR_OK;

  g.setClipRect(cx, cy, cw, ch);

  if (!isPng) {
    // ---- JPEG : décodage par blocs MCU, réduction 1/2, 1/4, 1/8 si trop grand ----
    if (!jpeg.open(path.c_str(), fOpen, fClose, jRead, jSeek, jDraw)) {
      if (g_file) g_file.close();
      res = DR_ERR_OPEN;
    } else {
      int w = jpeg.getWidth(), h = jpeg.getHeight();
      int opt = 0, div = 1;
      if (w > bw || h > bh) {
        const int opts[3] = { JPEG_SCALE_HALF, JPEG_SCALE_QUARTER, JPEG_SCALE_EIGHTH };
        for (int k = 0; k < 3; k++) {
          opt = opts[k];
          div = 2 << k;
          if (w / div <= bw && h / div <= bh) break;
        }
      }
      int dw = w / div, dh = h / div;
      gOx = bx + (bw - dw) / 2;
      gOy = by + (bh - dh) / 2;
      fillMargins(bx, by, bw, bh, gOx, gOy, dw, dh);
      int ok = jpeg.decode(0, 0, opt);
      jpeg.close();
      if (!ok) res = DR_ERR_DECODE;
    }
  } else {
    // ---- PNG : pas de réduction possible, l'image doit tenir dans la boîte ----
    int rc = png.open(path.c_str(), fOpen, fClose, pRead, pSeek, pDraw);
    if (rc != PNG_SUCCESS) {
      if (g_file) g_file.close();
      res = DR_ERR_OPEN;
    } else {
      int w = png.getWidth(), h = png.getHeight();
      if (w > bw || h > bh || w > SCREEN_W) {
        png.close();
        res = DR_ERR_TOO_BIG;
      } else {
        gOx = bx + (bw - w) / 2;
        gOy = by + (bh - h) / 2;
        fillMargins(bx, by, bw, bh, gOx, gOy, w, h);
        rc = png.decode(nullptr, 0);
        png.close();
        if (rc != PNG_SUCCESS) res = DR_ERR_DECODE;
      }
    }
  }
  g.clearClipRect();
  return res;
}

DrawResult PhotoManager::drawPhoto(int i, int bx, int by, int bw, int bh) {
  return render(i, bx, by, bw, bh, bx, by, bw, bh);
}

DrawResult PhotoManager::redrawRegion(int x, int y, int w, int h) {
  return render(_i, 0, 0, SCREEN_W, SCREEN_H, x, y, w, h);
}


// ======================================================================
// WebServerManager.cpp
// ======================================================================

WebServerManager web;

bool WebServerManager::begin(IPAddress& ip) {
  if (_srv) end();
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  if (!WiFi.softAP(AP_SSID, AP_PASS, 1, 0, 2)) {
    WiFi.mode(WIFI_STA);
    return false;
  }
  WiFi.setSleep(false);
  ip = WiFi.softAPIP();

  _srv = new WebServer(80);
  _srv->on("/", HTTP_GET, [this]() {
    _srv->send_P(200, "text/html; charset=utf-8", INDEX_HTML);
  });
  _srv->on(
    "/upload", HTTP_POST,
    [this]() {  // appelé quand le téléversement est terminé
      _srv->send(_upOk ? 200 : 500, "text/plain; charset=utf-8", _upOk ? _upMsg : (_upMsg.length() ? _upMsg : String("Aucun fichier reçu")));
      _upOk = false;
    },
    [this]() {
      onUpload();
    });
  _srv->onNotFound([this]() {  // redirige tout vers la page (portail captif simple)
    _srv->sendHeader("Location", "http://192.168.4.1/", true);
    _srv->send(302, "text/plain", "");
  });
  _srv->begin();
  _upFailed = _upOk = _upOpen = false;
  return true;
}

void WebServerManager::end() {
  if (_up) _up.close();
  SD.remove(TMP_UPLOAD);
  if (_srv) {
    _srv->stop();
    delete _srv;
    _srv = nullptr;
  }
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
}

void WebServerManager::handle() {
  if (_srv) _srv->handleClient();
}

void WebServerManager::failUpload(const char* msg) {
  _upFailed = true;
  _upOk = false;
  _upMsg = msg;
  if (_up) _up.close();
  SD.remove(TMP_UPLOAD);
}

// Le nom envoyé par le navigateur est IGNORÉ : on génère IMG_xxxx.jpg (jamais d'écrasement).
void WebServerManager::onUpload() {
  HTTPUpload& up = _srv->upload();
  if (up.status == UPLOAD_FILE_START) {
    _upFailed = false;
    _upOk = false;
    _upBytes = 0;
    _upMsg = "";
    if (_up) _up.close();
    SD.remove(TMP_UPLOAD);
    _up = SD.open(TMP_UPLOAD, FILE_WRITE);
    if (!_up) failUpload("Écriture sur la carte SD impossible");
  } else if (up.status == UPLOAD_FILE_WRITE) {
    if (_upFailed || !_up) return;
    if (_upBytes == 0) {  // signature JPEG obligatoire (FF D8 FF)
      if (up.currentSize < 3 || up.buf[0] != 0xFF || up.buf[1] != 0xD8 || up.buf[2] != 0xFF) {
        failUpload("Fichier non JPEG refusé");
        return;
      }
    }
    if (_upBytes + up.currentSize > MAX_UPLOAD_BYTES) {
      failUpload("Fichier trop volumineux");
      return;
    }
    size_t w = _up.write(up.buf, up.currentSize);
    if (w != up.currentSize) {
      failUpload("Carte SD pleine ou erreur d'écriture");
      return;
    }
    _upBytes += w;
  } else if (up.status == UPLOAD_FILE_END) {
    if (_upFailed) return;
    if (_up) _up.close();
    if (_upBytes == 0) {
      failUpload("Fichier vide");
      return;
    }
    String name = sdm.nextFreeName();
    if (!name.length()) {
      failUpload("Trop de fichiers");
      return;
    }
    if (!SD.rename(TMP_UPLOAD, String(PHOTO_DIR) + "/" + name)) {
      failUpload("Enregistrement impossible");
      return;
    }
    _upOk = true;
    _upMsg = name;
    _uploaded++;
    _dirty = true;
  } else if (up.status == UPLOAD_FILE_ABORTED) {
    failUpload("Transfert interrompu");
  }
}


// ======================================================================
// MenuManager.cpp
// ======================================================================

MenuManager ui;
#define G display.gfx

static const char* MAIN_ITEMS[4] = { "Transférer des images", "Gestion des images", "Paramètres", "Cadre photo" };
static const char* SET_ITEMS[3] = { "Luminosité", "Temps de défilement", "Retour" };

// =================== général ===================
void MenuManager::begin() {
  _scroll = settings.scrollMode;
  enter(ST_FRAME);
}

void MenuManager::update() {
  uint32_t now = millis();
  BtnEvent ev;
  if (buttons.poll(ev)) onButton(ev);
  switch (_st) {
    case ST_FRAME: updateFrame(now); break;
    case ST_TRANSFER:
      web.handle();
      drawTransferCount();
      break;
    case ST_MESSAGE:
      if ((int32_t)(now - _msgUntil) >= 0) enter(_afterMsg);
      break;
    default: break;
  }
}

void MenuManager::onButton(const BtnEvent& e) {
  switch (_st) {
    case ST_FRAME: frameButton(e); break;
    case ST_MENU: menuButton(e); break;
    case ST_TRANSFER:
      if (e.id == B_MODE) leaveTransfer();
      break;  // court ou long
    case ST_MANAGE: manageButton(e); break;
    case ST_CONFIRM: confirmButton(e); break;
    case ST_SETTINGS: settingsButton(e); break;
    case ST_MESSAGE: enter(_afterMsg); break;  // un message se ferme à la demande
  }
}

void MenuManager::enter(State s) {
  switch (s) {
    case ST_FRAME:
      _st = ST_FRAME;
      showCurrent();
      break;
    case ST_MENU: enterMenu(); break;
    case ST_MANAGE:
      if (sdm.count() == 0) enterMenu();
      else {
        _st = ST_MANAGE;
        drawManage(true);
      }
      break;
    case ST_SETTINGS:
      _st = ST_SETTINGS;
      drawSettings();
      break;
    default: enterMenu(); break;
  }
}

void MenuManager::showMessage(const String& t, const String& l, uint16_t col, State next) {
  display.fullScreenMessage(t, l, "", col);
  _st = ST_MESSAGE;
  _afterMsg = next;
  _msgUntil = millis() + MESSAGE_MS;
}

// =================== cadre photo ===================
void MenuManager::drawProblem(Problem p, const String& t, const String& l1, const String& l2) {
  _problem = p;
  display.fullScreenMessage(t, l1, l2, C_ERR);
}

void MenuManager::showCurrent() {
  _overlayUntil = 0;
  _lastChange = millis();
  _lastRetry = _lastChange;
  _problem = P_NONE;
  if (!sdm.ok()) {
    drawProblem(P_SD, "Carte SD absente", "Insérez une carte SD", "Nouvelle tentative automatique");
    return;
  }
  if (sdm.count() == 0) {
    drawProblem(P_EMPTY, "Aucune photo", "Menu : Transférer des images", "ou copiez des JPG dans /photos");
    return;
  }
  photos.clamp();
  DrawResult r = photos.drawCurrent();
  if (r == DR_ERR_OPEN) {  // carte retirée / remise ?
    if (!sdm.begin()) {
      drawProblem(P_SD, "Carte SD inaccessible", "Vérifiez la carte", "");
      return;
    }
    photos.clamp();
    r = photos.drawCurrent();
  }
  if (r == DR_OK) return;
  const char* msg = (r == DR_ERR_TOO_BIG) ? "PNG trop grand (max 480x320)"
                    : (r == DR_ERR_OPEN)  ? "Fichier illisible"
                                          : "Image illisible ou corrompue";
  drawProblem(P_IMAGE, msg, sdm.name(photos.index()), "");
}

void MenuManager::updateFrame(uint32_t now) {
  if (_problem == P_SD || _problem == P_EMPTY) {
    if (now - _lastRetry >= RETRY_MS) {
      _lastRetry = now;
      if (_problem == P_SD) {
        if (sdm.begin()) showCurrent();
      } else {
        sdm.rescan();
        if (sdm.count() > 0) showCurrent();
      }
    }
    return;
  }
  if (_overlayUntil && (int32_t)(now - _overlayUntil) >= 0) {
    _overlayUntil = 0;
    clearOverlay();
  }
  if (_scroll && !_paused && sdm.count() > 1 && (now - _lastChange) >= settings.delayMs()) {
    photos.next();
    showCurrent();  // en cas d'erreur, le défilement continue
  }
}

void MenuManager::frameButton(const BtnEvent& e) {
  if (e.id == B_MODE && e.type == EV_LONG) {
    enterMenu();
    return;
  }
  if (e.type == EV_LONG) return;
  switch (e.id) {
    case B_NEXT:
      photos.next();
      showCurrent();
      break;
    case B_PREV:
      photos.prev();
      showCurrent();
      break;
    case B_PLAY:
      if (_scroll) {
        _paused = !_paused;
        _lastChange = millis();  // reprise : délai complet
        showOverlay(_paused ? "Pause" : "Lecture");
      } else {
        showOverlay("Mode statique");
      }
      break;
    case B_MODE:
      _scroll = !_scroll;
      _paused = false;
      settings.scrollMode = _scroll;
      settings.save();
      _lastChange = millis();
      showOverlay(_scroll ? "Mode défilement" : "Mode statique");
      break;
    default: break;
  }
}

bool MenuManager::remoteNextPhoto() {
  if (sdm.count() == 0) return false;
  photos.next();
  if (_st == ST_FRAME) showCurrent();
  return true;
}

bool MenuManager::remotePreviousPhoto() {
  if (sdm.count() == 0) return false;
  photos.prev();
  if (_st == ST_FRAME) showCurrent();
  return true;
}

bool MenuManager::remoteSetBrightness(uint8_t percent) {
  if (percent < 10 || percent > 100) return false;
  settings.brightness = percent;
  settings.save();
  display.setBacklight(percent);
  return true;
}

bool MenuManager::remoteSetSlideInterval(uint16_t seconds) {
  for (uint8_t i = 0; i < DELAY_COUNT; i++) {
    if (DELAYS_S[i] == seconds) {
      settings.delayIdx = i;
      settings.save();
      _lastChange = millis();
      return true;
    }
  }
  return false;
}

void MenuManager::remotePhotoLibraryChanged() {
  photos.clamp();
  if (_st == ST_FRAME) showCurrent();
}

void MenuManager::remoteSetSlideshow(bool enabled) {
  _scroll = enabled;
  _paused = false;
  settings.scrollMode = enabled;
  settings.save();
  _lastChange = millis();
}

void MenuManager::showOverlay(const String& text) {
  G.fillRoundRect(8, 8, 220, 34, 8, C_OVL);
  G.setFont(&fonts::lgfxJapanGothic_20);
  G.setTextDatum(textdatum_t::middle_left);
  G.setTextColor(C_TXT, C_OVL);
  G.drawString(text, 20, 25);
  _overlayUntil = millis() + MODE_OVERLAY_MS;
}

void MenuManager::clearOverlay() {
  if (_problem != P_NONE) {
    showCurrent();
    return;
  }
  photos.redrawRegion(8, 8, 220, 34);  // re-décodage limité à la zone
}

// =================== menu principal ===================
void MenuManager::enterMenu() {
  _st = ST_MENU;
  _editing = false;
  drawMenu();
}

void MenuManager::drawMenuItem(int i) {
  int y = 56 + i * 58;
  bool sel = (i == _msel);
  G.fillRoundRect(40, y, 400, 50, 10, sel ? C_SEL : C_BTN);
  if (sel) G.drawRoundRect(40, y, 400, 50, 10, C_TXT);
  G.setFont(&fonts::lgfxJapanGothic_24);
  G.setTextDatum(textdatum_t::middle_center);
  G.setTextColor(C_TXT, sel ? C_SEL : C_BTN);
  G.drawString(MAIN_ITEMS[i], 240, y + 25);
}

void MenuManager::drawMenu() {
  G.fillScreen(C_BG);
  G.setFont(&fonts::lgfxJapanGothic_28);
  G.setTextDatum(textdatum_t::middle_center);
  G.setTextColor(C_TXT, C_BG);
  G.drawString("Menu principal", 240, 28);
  for (int i = 0; i < 4; i++) drawMenuItem(i);
  display.hintBar("Préc/Suiv : choisir     Play : ouvrir");
}

void MenuManager::menuButton(const BtnEvent& e) {
  if (e.type == EV_LONG) return;  // appui long : on reste dans le menu principal
  int old = _msel;
  switch (e.id) {
    case B_NEXT:
      _msel = (_msel + 1) % 4;
      drawMenuItem(old);
      drawMenuItem(_msel);
      break;
    case B_PREV:
      _msel = (_msel + 3) % 4;
      drawMenuItem(old);
      drawMenuItem(_msel);
      break;
    case B_PLAY:
      if (_msel == 0) enterTransfer();
      else if (_msel == 1) enterManage();
      else if (_msel == 2) {
        _ssel = 0;
        _editing = false;
        enter(ST_SETTINGS);
      } else enter(ST_FRAME);  // reprend le mode précédent
      break;
    default: break;
  }
}

// =================== transfert Wi-Fi ===================
void MenuManager::enterTransfer() {
  if (!sdm.ok()) {
    showMessage("Carte SD absente", "Transfert impossible", C_ERR, ST_MENU);
    return;
  }
  display.fullScreenMessage("Démarrage du Wi-Fi...", "", "", C_TXT);
  IPAddress ip;
  if (!web.begin(ip)) {
    showMessage("Wi-Fi impossible", "Échec du point d'accès", C_ERR, ST_MENU);
    return;
  }
  _ip = ip.toString();
  web.resetCounters();
  _lastCount = 0xFFFF;
  _st = ST_TRANSFER;
  drawTransfer();
}

void MenuManager::drawTransfer() {
  G.fillScreen(C_BG);
  G.setTextDatum(textdatum_t::middle_left);
  G.setFont(&fonts::lgfxJapanGothic_28);
  G.setTextColor(C_TXT, C_BG);
  G.drawString("Transfert d'images", 20, 28);
  G.setFont(&fonts::lgfxJapanGothic_20);
  G.setTextColor(C_DIM, C_BG);
  G.drawString("1. Connectez-vous au Wi-Fi :", 20, 75);
  G.setTextColor(C_TXT, C_BG);
  G.drawString(String("   ") + AP_SSID, 20, 100);
  G.setTextColor(C_DIM, C_BG);
  G.drawString("2. Mot de passe :", 20, 135);
  G.setTextColor(C_TXT, C_BG);
  G.drawString(String("   ") + AP_PASS, 20, 160);
  G.setTextColor(C_DIM, C_BG);
  G.drawString("3. Ouvrez dans le navigateur :", 20, 195);
  G.setTextColor(C_OK, C_BG);
  G.drawString(String("   http://") + _ip, 20, 220);
  G.setFont(&fonts::lgfxJapanGothic_16);
  G.setTextColor(C_DIM, C_BG);
  G.drawString("Si le téléphone propose de rester connecté sans Internet : accepter.", 20, 255);
  _lastCount = 0xFFFF;
  drawTransferCount();
  display.hintBar("Mode : quitter le transfert");
}

void MenuManager::drawTransferCount() {
  if (web.uploaded() == _lastCount) return;  // ne redessine que si le compteur change
  _lastCount = web.uploaded();
  G.fillRect(0, 268, SCREEN_W, 24, C_BG);
  G.setFont(&fonts::lgfxJapanGothic_20);
  G.setTextDatum(textdatum_t::middle_left);
  G.setTextColor(C_TXT, C_BG);
  G.drawString(String("Photos reçues : ") + _lastCount, 20, 280);
}

void MenuManager::leaveTransfer() {
  uint16_t n = web.uploaded();
  bool dirty = web.dirty();
  web.end();
  if (dirty) sdm.rescan();  // liste mise à jour après le transfert
  photos.clamp();
  web.resetCounters();
  if (n > 0) showMessage("Transfert terminé", String(n) + " photo(s) ajoutée(s)", C_OK, ST_MENU);
  else enterMenu();
}

// =================== gestion des images ===================
void MenuManager::enterManage() {
  if (!sdm.ok()) {
    showMessage("Carte SD absente", "", C_ERR, ST_MENU);
    return;
  }
  if (sdm.count() == 0) {
    showMessage("Aucune photo", "", C_TXT, ST_MENU);
    return;
  }
  _mIdx = constrain(photos.index(), 0, sdm.count() - 1);
  _st = ST_MANAGE;
  drawManage(true);
}

void MenuManager::drawManage(bool full) {
  if (full) {
    G.fillScreen(C_BG);
    G.setFont(&fonts::lgfxJapanGothic_24);
    G.setTextDatum(textdatum_t::middle_center);
    G.setTextColor(C_TXT, C_BG);
    G.drawString("Gestion des images", 240, 20);
  }
  // aperçu réduit dans une boîte 240x160 (décodage par blocs, pas de grosse RAM)
  DrawResult r = photos.drawPhoto(_mIdx, 120, 40, 240, 160);
  if (r != DR_OK) {
    G.fillRect(120, 40, 240, 160, C_BTN);
    G.setFont(&fonts::lgfxJapanGothic_16);
    G.setTextDatum(textdatum_t::middle_center);
    G.setTextColor(C_DIM, C_BTN);
    G.drawString(r == DR_ERR_TOO_BIG ? "Aperçu indisponible (PNG)" : "Image illisible", 240, 120);
  }
  G.fillRect(0, 204, SCREEN_W, 88, C_BG);
  G.setTextDatum(textdatum_t::middle_center);
  G.setFont(&fonts::lgfxJapanGothic_20);
  G.setTextColor(C_TXT, C_BG);
  G.drawString(sdm.name(_mIdx), 240, 218);
  G.setTextColor(C_DIM, C_BG);
  G.drawString(String(_mIdx + 1) + " / " + String(sdm.count()), 240, 244);
  G.setFont(&fonts::lgfxJapanGothic_16);
  G.drawString("Mode long : retour au menu", 240, 272);
  display.hintBar("Préc/Suiv : parcourir     Mode : supprimer");
}

void MenuManager::manageButton(const BtnEvent& e) {
  if (e.id == B_MODE && e.type == EV_LONG) {
    enterMenu();
    return;
  }
  if (e.type == EV_LONG) return;
  int n = sdm.count();
  switch (e.id) {
    case B_NEXT:
      _mIdx = (_mIdx + 1) % n;
      photos.setIndex(_mIdx);
      drawManage(false);
      break;
    case B_PREV:
      _mIdx = (_mIdx + n - 1) % n;
      photos.setIndex(_mIdx);
      drawManage(false);
      break;
    case B_MODE:
      _st = ST_CONFIRM;
      drawConfirm();
      break;  // jamais de suppression directe
    default: break;
  }
}

void MenuManager::drawConfirm() {
  G.fillRoundRect(50, 80, 380, 150, 12, C_BTN);
  G.drawRoundRect(50, 80, 380, 150, 12, C_ERR);
  G.setTextDatum(textdatum_t::middle_center);
  G.setFont(&fonts::lgfxJapanGothic_24);
  G.setTextColor(C_TXT, C_BTN);
  G.drawString("Supprimer cette image ?", 240, 115);
  G.setFont(&fonts::lgfxJapanGothic_20);
  G.setTextColor(C_EDIT, C_BTN);
  G.drawString(sdm.name(_mIdx), 240, 155);
  G.setFont(&fonts::lgfxJapanGothic_16);
  G.setTextColor(C_DIM, C_BTN);
  G.drawString("Play : supprimer      Mode : annuler", 240, 200);
}

void MenuManager::confirmButton(const BtnEvent& e) {
  if (e.id == B_MODE) {
    _st = ST_MANAGE;
    drawManage(true);
    return;
  }  // court ou long = annuler
  if (e.id == B_PLAY && e.type == EV_SHORT) doDelete();
}

void MenuManager::doDelete() {
  String nm = sdm.name(_mIdx);
  if (!sdm.removeAt(_mIdx)) {
    showMessage("Erreur", "Suppression impossible", C_ERR, ST_MANAGE);
    return;
  }
  photos.clamp();
  if (sdm.count() == 0) {
    showMessage("Image supprimée", nm, C_OK, ST_MENU);
    return;
  }
  if (_mIdx >= sdm.count()) _mIdx = sdm.count() - 1;
  photos.setIndex(_mIdx);
  showMessage("Image supprimée", nm, C_OK, ST_MANAGE);
}

// =================== paramètres ===================
void MenuManager::drawSettingsRow(int i) {
  int y = 60 + i * 66;
  bool sel = (i == _ssel);
  uint16_t bg = sel ? (_editing ? C_EDIT : C_SEL) : C_BTN;
  G.fillRoundRect(30, y, 420, 56, 10, bg);
  G.setFont(&fonts::lgfxJapanGothic_24);
  G.setTextColor(sel && _editing ? TFT_BLACK : C_TXT, bg);
  G.setTextDatum(textdatum_t::middle_left);
  G.drawString(SET_ITEMS[i], 46, y + 28);
  String v = "";
  if (i == 0) v = String(settings.brightness) + " %";
  if (i == 1) v = String(DELAYS_S[settings.delayIdx]) + " s";
  if (v.length()) {
    if (sel && _editing) v = "< " + v + " >";
    G.setTextDatum(textdatum_t::middle_right);
    G.drawString(v, 436, y + 28);
  }
}

void MenuManager::drawSettings() {
  G.fillScreen(C_BG);
  G.setFont(&fonts::lgfxJapanGothic_28);
  G.setTextDatum(textdatum_t::middle_center);
  G.setTextColor(C_TXT, C_BG);
  G.drawString("Paramètres", 240, 28);
  for (int i = 0; i < 3; i++) drawSettingsRow(i);
  display.hintBar(_editing ? "Préc/Suiv : changer   Play : valider   Mode : annuler"
                           : "Préc/Suiv : choisir   Play : modifier   Mode : retour");
}

void MenuManager::settingsButton(const BtnEvent& e) {
  // Mode long : retour au menu principal (annule une modification en cours)
  if (e.id == B_MODE && e.type == EV_LONG) {
    if (_editing) {
      settings.brightness = _bkBri;
      settings.delayIdx = _bkDly;
      display.setBacklight(settings.brightness);
    }
    enterMenu();
    return;
  }
  if (e.type == EV_LONG) return;

  if (!_editing) {
    int old = _ssel;
    switch (e.id) {
      case B_NEXT:
        _ssel = (_ssel + 1) % 3;
        drawSettingsRow(old);
        drawSettingsRow(_ssel);
        break;
      case B_PREV:
        _ssel = (_ssel + 2) % 3;
        drawSettingsRow(old);
        drawSettingsRow(_ssel);
        break;
      case B_PLAY:
        if (_ssel == 2) enterMenu();
        else {
          _bkBri = settings.brightness;
          _bkDly = settings.delayIdx;
          _editing = true;
          drawSettings();
        }
        break;
      case B_MODE: enterMenu(); break;
      default: break;
    }
  } else {
    switch (e.id) {
      case B_NEXT:
      case B_PREV:
        {
          int dir = (e.id == B_NEXT) ? 1 : -1;
          if (_ssel == 0) {
            int b = constrain((int)settings.brightness + dir * 10, 10, 100);
            settings.brightness = b;
            display.setBacklight(b);  // appliqué en direct
          } else {
            int d = constrain((int)settings.delayIdx + dir, 0, DELAY_COUNT - 1);
            settings.delayIdx = d;
          }
          drawSettingsRow(_ssel);
          break;
        }
      case B_PLAY:
        settings.save();
        _editing = false;
        showMessage("Paramètres sauvegardés", "", C_OK, ST_SETTINGS);
        break;
      case B_MODE:  // annuler
        settings.brightness = _bkBri;
        settings.delayIdx = _bkDly;
        display.setBacklight(settings.brightness);
        _editing = false;
        drawSettings();
        break;
      default: break;
    }
  }
}


// ======================================================================
// MQTT NEXUS
// ======================================================================

static String nexusTopic(const char* leaf) {
  return nexusTopicPrefix + "/" + leaf;
}

static bool publishJson(const String& topic, JsonDocument& document, bool retained = false) {
  char payload[1536];
  size_t length = serializeJson(document, payload, sizeof(payload));
  return length > 0 && length < sizeof(payload) && nexusMqtt.publish(topic.c_str(), payload, retained);
}

static void publishNexusState(bool online, const char* reason = nullptr) {
  StaticJsonDocument<1536> state;
  state["schema"] = 1;
  state["online"] = online;
  state["model"] = "ESP32-S3 Photo Frame";
  state["fw"] = "1.0.0-nexus";
  JsonObject capabilities = state.createNestedObject("capabilities");
  JsonArray metrics = capabilities.createNestedArray("metrics");
  JsonObject metric = metrics.createNestedObject();
  metric["key"] = "photos_count"; metric["label"] = "Photos sur la carte SD"; metric["unit"] = "photo(s)"; metric["precision"] = 0;
  metric = metrics.createNestedObject();
  metric["key"] = "current_photo"; metric["label"] = "Photo affichée"; metric["unit"] = "#"; metric["precision"] = 0;
  metric = metrics.createNestedObject();
  metric["key"] = "brightness"; metric["label"] = "Luminosité"; metric["unit"] = "%"; metric["precision"] = 0;
  metric = metrics.createNestedObject();
  metric["key"] = "slide_interval_s"; metric["label"] = "Intervalle du diaporama"; metric["unit"] = "s"; metric["precision"] = 0;
  metric = metrics.createNestedObject();
  metric["key"] = "slideshow"; metric["label"] = "Diaporama actif"; metric["unit"] = ""; metric["precision"] = 0;
  JsonArray commands = capabilities.createNestedArray("commands");
  JsonObject command = commands.createNestedObject();
  command["key"] = "next_photo"; command["label"] = "Photo suivante"; command["kind"] = "action";
  command = commands.createNestedObject();
  command["key"] = "previous_photo"; command["label"] = "Photo précédente"; command["kind"] = "action";
  command = commands.createNestedObject();
  command["key"] = "slideshow"; command["label"] = "Diaporama"; command["kind"] = "boolean";
  command = commands.createNestedObject();
  command["key"] = "set_brightness"; command["label"] = "Régler la luminosité"; command["kind"] = "number"; command["unit"] = "%";
  command = commands.createNestedObject();
  command["key"] = "set_interval"; command["label"] = "Régler l’intervalle"; command["kind"] = "number"; command["unit"] = "s";
  command = commands.createNestedObject();
  command["key"] = "restart"; command["label"] = "Redémarrer"; command["kind"] = "action";
  JsonArray widgets = capabilities.createNestedArray("widgets");
  widgets.add("photo-frame");
  state["uptime"] = millis() / 1000UL;
  state["ts"] = millis();
  if (online) {
    state["ip"] = WiFi.localIP().toString();
    state["mac"] = WiFi.macAddress();
    state["rssi"] = WiFi.RSSI();
  }
  if (reason) state["reason"] = reason;
  publishJson(nexusTopic("state"), state, true);
}

static void publishNexusTelemetry() {
  StaticJsonDocument<512> telemetry;
  telemetry["schema"] = 1;
  telemetry["ts"] = millis();
  telemetry["seq"] = ++nexusSequence;
  JsonObject values = telemetry.createNestedObject("values");
  values["photos_count"] = sdm.count();
  values["current_photo"] = sdm.count() > 0 ? photos.index() + 1 : 0;
  values["brightness"] = settings.brightness;
  values["slide_interval_s"] = DELAYS_S[settings.delayIdx];
  values["slideshow"] = settings.scrollMode ? 1 : 0;
  JsonObject meta = telemetry.createNestedObject("meta");
  meta["rssi"] = WiFi.RSSI();
  meta["uptime"] = millis() / 1000UL;
  publishJson(nexusTopic("telemetry"), telemetry);
}

static void publishPhotoResponse(const char* id, const char* action, bool ok, const char* error = nullptr,
                                 const char* phase = nullptr, const char* name = nullptr) {
  StaticJsonDocument<512> response;
  response["schema"] = 1;
  response["id"] = id;
  response["action"] = action;
  response["ok"] = ok;
  if (error) response["error"] = error;
  if (phase) response["phase"] = phase;
  if (name) response["name"] = name;
  publishJson(nexusTopic("photos/response"), response);
}

static int findNexusPhoto(const String& name) {
  if (!name.length() || name.length() > 120 || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0 || name.indexOf("..") >= 0) return -1;
  for (int i = 0; i < sdm.count(); ++i) if (sdm.name(i) == name) return i;
  return -1;
}

static void handleNexusPhotoList(const char* id, JsonObjectConst request) {
  const int offset = request["offset"] | 0;
  int limit = request["limit"] | 8;
  if (offset < 0 || limit < 1) { publishPhotoResponse(id, "list", false, "pagination_invalide"); return; }
  if (limit > 8) limit = 8;
  sdm.rescan();
  StaticJsonDocument<4096> response;
  response["schema"] = 1;
  response["id"] = id;
  response["action"] = "list";
  response["ok"] = true;
  response["offset"] = offset;
  response["total"] = sdm.count();
  JsonArray photosList = response.createNestedArray("photos");
  const int end = min(offset + limit, sdm.count());
  for (int i = offset; i < end; ++i) {
    JsonObject item = photosList.createNestedObject();
    item["name"] = sdm.name(i);
    File photo = SD.open(sdm.path(i), FILE_READ);
    item["size"] = photo ? photo.size() : 0;
    if (photo) photo.close();
  }
  publishJson(nexusTopic("photos/response"), response);
}

static void handleNexusPhotoPreview(const char* id, const String& name) {
  const int index = findNexusPhoto(name);
  if (index < 0) { publishPhotoResponse(id, "preview", false, "photo_introuvable", "done"); return; }
  File photo = SD.open(sdm.path(index), FILE_READ);
  if (!photo) { publishPhotoResponse(id, "preview", false, "lecture_impossible", "done"); return; }
  const size_t size = photo.size();
  if (!size || size > 8UL * 1024UL * 1024UL) {
    photo.close();
    publishPhotoResponse(id, "preview", false, "photo_trop_volumineuse_8Mo_max", "done");
    return;
  }
  const uint32_t chunks = (size + NEXUS_PHOTO_CHUNK_BYTES - 1) / NEXUS_PHOTO_CHUNK_BYTES;
  StaticJsonDocument<512> start;
  start["schema"] = 1; start["id"] = id; start["action"] = "preview"; start["ok"] = true;
  start["phase"] = "start"; start["name"] = name; start["size"] = size; start["chunks"] = chunks;
  String lower = name; lower.toLowerCase();
  start["mime"] = lower.endsWith(".png") ? "image/png" : "image/jpeg";
  if (!publishJson(nexusTopic("photos/response"), start)) {
    photo.close();
    return;
  }
  byte buffer[NEXUS_PHOTO_CHUNK_BYTES];
  size_t sent = 0;
  for (uint32_t indexChunk = 0; indexChunk < chunks; ++indexChunk) {
    const size_t requested = min((size_t)NEXUS_PHOTO_CHUNK_BYTES, size - sent);
    const size_t read = photo.read(buffer, requested);
    if (read != requested) { photo.close(); publishPhotoResponse(id, "preview", false, "lecture_incomplete", "done"); return; }
    const String topic = nexusTopicPrefix + "/photos/preview/" + id + "/" + String(indexChunk);
    if (!nexusMqtt.publish(topic.c_str(), buffer, (unsigned int)read, false)) {
      photo.close(); publishPhotoResponse(id, "preview", false, "publication_incomplete", "done"); return;
    }
    sent += read;
    delay(2);
  }
  photo.close();
  publishPhotoResponse(id, "preview", true, nullptr, "done");
}

static void startNexusPhotoUpload(const char* id, JsonObjectConst request) {
  const size_t size = request["size"] | 0;
  const uint32_t chunks = request["chunks"] | 0;
  const uint32_t expected = (size + NEXUS_PHOTO_CHUNK_BYTES - 1) / NEXUS_PHOTO_CHUNK_BYTES;
  if (size < 3 || size > MAX_UPLOAD_BYTES || chunks != expected) {
    publishPhotoResponse(id, "upload_start", false, "taille_ou_nombre_de_blocs_invalide");
    return;
  }
  if (nexusPhotoUpload) nexusPhotoUpload.close();
  SD.remove(NEXUS_PHOTO_UPLOAD_TMP);
  nexusPhotoUpload = SD.open(NEXUS_PHOTO_UPLOAD_TMP, FILE_WRITE);
  if (!nexusPhotoUpload) { publishPhotoResponse(id, "upload_start", false, "carte_sd_indisponible"); return; }
  nexusPhotoUploadId = id;
  nexusPhotoUploadExpectedBytes = size;
  nexusPhotoUploadReceivedBytes = 0;
  nexusPhotoUploadExpectedChunks = chunks;
  nexusPhotoUploadNextChunk = 0;
  nexusPhotoUploadFailed = false;
  publishPhotoResponse(id, "upload_start", true);
}

static void handleNexusUploadChunk(const String& topic, const byte* payload, unsigned int length) {
  const String prefix = nexusTopic("photos/upload/");
  if (!topic.startsWith(prefix) || !nexusPhotoUpload || nexusPhotoUploadFailed) return;
  const String suffix = topic.substring(prefix.length());
  const int slash = suffix.lastIndexOf('/');
  if (slash < 1 || suffix.substring(0, slash) != nexusPhotoUploadId) return;
  const uint32_t index = (uint32_t)suffix.substring(slash + 1).toInt();
  if (index != nexusPhotoUploadNextChunk || !length || length > NEXUS_PHOTO_CHUNK_BYTES ||
      nexusPhotoUploadReceivedBytes + length > nexusPhotoUploadExpectedBytes) {
    nexusPhotoUploadFailed = true;
    return;
  }
  if (nexusPhotoUploadReceivedBytes == 0 && (length < 3 || payload[0] != 0xff || payload[1] != 0xd8 || payload[2] != 0xff)) {
    nexusPhotoUploadFailed = true;
    return;
  }
  if (nexusPhotoUpload.write(payload, length) != length) { nexusPhotoUploadFailed = true; return; }
  nexusPhotoUploadReceivedBytes += length;
  nexusPhotoUploadNextChunk++;
}

static void handleNexusPhotoRequest(const byte* payload, unsigned int length) {
  StaticJsonDocument<768> requestDoc;
  if (deserializeJson(requestDoc, payload, length) || requestDoc["schema"] != 1) return;
  const char* id = requestDoc["id"];
  const char* action = requestDoc["action"];
  if (!id || !action || strlen(id) != 36) return;
  JsonObjectConst request = requestDoc.as<JsonObjectConst>();
  if (strcmp(action, "list") == 0) { handleNexusPhotoList(id, request); return; }
  if (strcmp(action, "preview") == 0) {
    const char* name = request["name"];
    if (!name) { publishPhotoResponse(id, "preview", false, "nom_absent", "done"); return; }
    handleNexusPhotoPreview(id, String(name));
    return;
  }
  if (strcmp(action, "delete") == 0) {
    const char* name = request["name"];
    const int index = name ? findNexusPhoto(String(name)) : -1;
    if (index < 0) { publishPhotoResponse(id, "delete", false, "photo_introuvable"); return; }
    if (!sdm.removeAt(index)) { publishPhotoResponse(id, "delete", false, "suppression_impossible"); return; }
    ui.remotePhotoLibraryChanged();
    publishPhotoResponse(id, "delete", true);
    return;
  }
  if (strcmp(action, "upload_start") == 0) { startNexusPhotoUpload(id, request); return; }
  if (strcmp(action, "upload_finish") == 0) {
    if (nexusPhotoUpload) nexusPhotoUpload.close();
    if (nexusPhotoUploadId != id || nexusPhotoUploadFailed ||
        nexusPhotoUploadReceivedBytes != nexusPhotoUploadExpectedBytes || nexusPhotoUploadNextChunk != nexusPhotoUploadExpectedChunks) {
      SD.remove(NEXUS_PHOTO_UPLOAD_TMP);
      nexusPhotoUploadId = "";
      publishPhotoResponse(id, "upload_finish", false, "transfert_incomplet");
      return;
    }
    String name = sdm.nextFreeName();
    if (!name.length() || !SD.rename(NEXUS_PHOTO_UPLOAD_TMP, String(PHOTO_DIR) + "/" + name)) {
      SD.remove(NEXUS_PHOTO_UPLOAD_TMP);
      nexusPhotoUploadId = "";
      publishPhotoResponse(id, "upload_finish", false, "enregistrement_impossible");
      return;
    }
    nexusPhotoUploadId = "";
    sdm.rescan();
    ui.remotePhotoLibraryChanged();
    publishPhotoResponse(id, "upload_finish", true, nullptr, nullptr, name.c_str());
  }
}

static bool setRemoteValue(const char* command, JsonObjectConst args, String& error) {
  if (strcmp(command, "next_photo") == 0) {
    if (!ui.remoteNextPhoto()) {
      error = "aucune_photo";
      return false;
    }
    return true;
  }
  if (strcmp(command, "previous_photo") == 0) {
    if (!ui.remotePreviousPhoto()) {
      error = "aucune_photo";
      return false;
    }
    return true;
  }
  if (strcmp(command, "slideshow") == 0) {
    JsonVariantConst value = args["value"];
    if (!value.is<bool>()) {
      error = "valeur_booleenne_requise";
      return false;
    }
    ui.remoteSetSlideshow(value.as<bool>());
    return true;
  }
  if (strcmp(command, "set_brightness") == 0) {
    JsonVariantConst value = args["value"];
    if (!value.is<int>()) {
      error = "luminosite_entiere_requise";
      return false;
    }
    int percent = value.as<int>();
    if (percent < 10 || percent > 100 || !ui.remoteSetBrightness((uint8_t)percent)) {
      error = "luminosite_hors_plage_10_100";
      return false;
    }
    return true;
  }
  if (strcmp(command, "set_interval") == 0) {
    JsonVariantConst value = args["value"].isNull() ? args["seconds"] : args["value"];
    if (!value.is<int>()) {
      error = "intervalle_entier_requis";
      return false;
    }
    if (!ui.remoteSetSlideInterval((uint16_t)value.as<int>())) {
      error = "intervalle_non_pris_en_charge_3_5_10_15_30_60";
      return false;
    }
    return true;
  }
  error = "commande_inconnue";
  return false;
}

static void handleNexusCommand(const byte* payload, unsigned int length) {
  StaticJsonDocument<512> request;
  if (deserializeJson(request, payload, length)) return;
  const char* id = request["id"];
  const char* command = request["cmd"];
  if (!id || !command || request["schema"] != 1) return;

  JsonObjectConst args = request["args"].as<JsonObjectConst>();
  String error;
  bool restart = strcmp(command, "restart") == 0;
  bool ok = restart || setRemoteValue(command, args, error);

  StaticJsonDocument<384> ack;
  ack["schema"] = 1;
  ack["id"] = id;
  ack["ok"] = ok;
  if (ok) ack["result"]["applied"] = true;
  else {
    ack["result"] = nullptr;
    ack["error"] = error;
  }
  ack["ts"] = millis();
  if (publishJson(nexusTopic("command/ack"), ack) && restart) {
    nexusRestartPending = true;
    nexusRestartAt = millis() + 500;
  }
}

static bool applyNexusConfig(JsonObjectConst settingsObject, String& error) {
  uint8_t brightness = settings.brightness;
  uint16_t interval = DELAYS_S[settings.delayIdx];
  bool slideshow = settings.scrollMode;

  if (settingsObject.containsKey("brightness_pct")) {
    JsonVariantConst value = settingsObject["brightness_pct"];
    if (!value.is<int>() || value.as<int>() < 10 || value.as<int>() > 100) {
      error = "brightness_pct_hors_plage_10_100";
      return false;
    }
    brightness = (uint8_t)value.as<int>();
  }
  if (settingsObject.containsKey("slide_interval_seconds")) {
    JsonVariantConst value = settingsObject["slide_interval_seconds"];
    if (!value.is<int>()) {
      error = "slide_interval_seconds_invalide";
      return false;
    }
    interval = (uint16_t)value.as<int>();
    bool supported = false;
    for (uint8_t i = 0; i < DELAY_COUNT; i++)
      if (DELAYS_S[i] == interval) supported = true;
    if (!supported) {
      error = "intervalle_non_pris_en_charge_3_5_10_15_30_60";
      return false;
    }
  }
  if (settingsObject.containsKey("slideshow_enabled")) {
    JsonVariantConst value = settingsObject["slideshow_enabled"];
    if (!value.is<bool>()) {
      error = "slideshow_enabled_booleen_requis";
      return false;
    }
    slideshow = value.as<bool>();
  }
  for (JsonPairConst setting : settingsObject) {
    const char* key = setting.key().c_str();
    if (strcmp(key, "brightness_pct") != 0 && strcmp(key, "slide_interval_seconds") != 0 && strcmp(key, "slideshow_enabled") != 0) {
      error = "cle_de_configuration_inconnue";
      return false;
    }
  }

  ui.remoteSetBrightness(brightness);
  ui.remoteSetSlideInterval(interval);
  ui.remoteSetSlideshow(slideshow);
  return true;
}

static void handleNexusConfig(const byte* payload, unsigned int length) {
  StaticJsonDocument<768> request;
  if (deserializeJson(request, payload, length)) return;
  if (request["schema"] != 1 || !request["revision"].is<unsigned int>()) return;
  JsonObjectConst settingsObject = request["settings"].as<JsonObjectConst>();
  String error;
  bool applied = !settingsObject.isNull() && applyNexusConfig(settingsObject, error);

  StaticJsonDocument<768> state;
  state["schema"] = 1;
  state["revision"] = request["revision"];
  state["settings"] = request["settings"];
  state["applied"] = applied;
  if (!applied) state["error"] = error.length() ? error : "configuration_invalide";
  state["ts"] = millis();
  publishJson(nexusTopic("config/state"), state, true);
}

static void nexusMqttCallback(char* topic, byte* payload, unsigned int length) {
  if (strcmp(topic, nexusTopic("command").c_str()) == 0) handleNexusCommand(payload, length);
  else if (strcmp(topic, nexusTopic("config").c_str()) == 0) handleNexusConfig(payload, length);
  else if (strcmp(topic, nexusTopic("photos/request").c_str()) == 0) handleNexusPhotoRequest(payload, length);
  else if (String(topic).startsWith(nexusTopic("photos/upload/"))) handleNexusUploadChunk(String(topic), payload, length);
}

void nexusMqttBegin() {
  nexusTopicPrefix = String("nexus/v1/") + FRAME_DEVICE_ID;
  nexusMqtt.setServer(FRAME_MQTT_HOST, FRAME_MQTT_PORT);
  nexusMqtt.setCallback(nexusMqttCallback);
  nexusMqtt.setBufferSize(2048);
  nexusMqtt.setKeepAlive(30);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.begin(FRAME_WIFI_SSID, FRAME_WIFI_PASSWORD);
  nexusLastWifiAttempt = millis();
}

void nexusMqttUpdate() {
  uint32_t now = millis();
  if (WiFi.status() != WL_CONNECTED) {
    if ((uint32_t)(now - nexusLastWifiAttempt) >= 15000) {
      nexusLastWifiAttempt = now;
      WiFi.reconnect();
    }
  } else if (!nexusMqtt.connected() && (uint32_t)(now - nexusLastMqttAttempt) >= 5000) {
    nexusLastMqttAttempt = now;
    String stateTopic = nexusTopic("state");
    const char* will = "{\"schema\":1,\"online\":false,\"reason\":\"lwt\"}";
    if (nexusMqtt.connect(FRAME_MQTT_CLIENT_ID, FRAME_MQTT_USERNAME, FRAME_MQTT_PASSWORD,
                          stateTopic.c_str(), 1, true, will)) {
      publishNexusState(true);
      nexusMqtt.subscribe(nexusTopic("command").c_str(), 1);
      nexusMqtt.subscribe(nexusTopic("config").c_str(), 1);
      nexusMqtt.subscribe(nexusTopic("photos/request").c_str(), 1);
      nexusMqtt.subscribe(nexusTopic("photos/upload/#").c_str(), 1);
      Serial.println("NEXUS MQTT : connecté");
      nexusLastTelemetry = 0;
    } else {
      Serial.printf("NEXUS MQTT : connexion refusée (%d)\n", nexusMqtt.state());
    }
  }

  if (nexusMqtt.connected()) {
    nexusMqtt.loop();
    if ((uint32_t)(now - nexusLastTelemetry) >= 15000) {
      nexusLastTelemetry = now;
      publishNexusTelemetry();
      publishNexusState(true);
    }
  }
  if (nexusRestartPending && (int32_t)(now - nexusRestartAt) >= 0) ESP.restart();
}


// ======================================================================
// setup() / loop()
// ======================================================================
void setup() {
  Serial.begin(115200);
  settings.load();
  buttons.begin();
  display.begin();
  display.setBacklight(settings.brightness);
  bool ok = sdm.begin();
  Serial.printf("SD : %s, %d photo(s), PSRAM : %u octets\n", ok ? "OK" : "ABSENTE", sdm.count(), (unsigned)ESP.getPsramSize());
  ui.begin();
  nexusMqttBegin();
}

void loop() {
  ui.update();  // boutons, diaporama, menus, serveur web : tout est non bloquant (millis())
  nexusMqttUpdate();
  delay(1);  // laisse respirer la tâche idle / watchdog
}
