export const mobile = String.raw`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NEXUS Remote</title>
<style>*{box-sizing:border-box}body{max-width:620px;margin:auto;padding:20px;font:16px system-ui;color:#eef6ff;background:#10141b}h1{font-size:23px;letter-spacing:1px}small{color:#64dcef}article{padding:16px;border-radius:18px;background:#1a222e;margin:12px 0;overflow-wrap:anywhere}button,input{min-height:48px;min-width:52px;padding:8px 14px;margin:6px 6px 0 0;background:#234052;color:white;border:0;border-radius:12px;font:inherit;accent-color:#36d4f1}input[type=range]{width:100%;margin:0}p{color:#b4c5d4;line-height:1.55}</style>
<h1>NEXUS <small>Remote</small></h1><p id="status">Connexion…</p><main></main>
<script>
const statusEl=document.querySelector('#status'),main=document.querySelector('main')
const code=location.hash.slice(1)
history.replaceState(null,'','/')
let token=localStorage.getItem('access')||'',pending=false
function element(parent,type,text){
const item=document.createElement(type);item.textContent=text;parent.append(item);return item
}
async function call(op,data={}){
const res=await fetch('/'+op,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
if(!res.ok)throw Error(res.status===401?'Association expirée ou révoquée. Scannez un nouveau code.':'Commande indisponible')
return res.json()
}
async function refresh(){
if(pending||main.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return
pending=true
try{
const snapshot=await call('data')
statusEl.textContent='Connecté · '+new Date().toLocaleTimeString()
main.replaceChildren()
element(main,'article',snapshot.weather)
for(const d of snapshot.devices){
const card=element(main,'article','')
element(card,'strong',d.name)
element(card,'small',' · '+d.status)
for(const [k,v] of Object.entries(d.values||{}))element(card,'p',k+' · '+v)
if(!d.control||d.status!=='ready')continue
const send=value=>call('control',{id:d.id,value}).then(()=>statusEl.textContent='Commande envoyée').catch(e=>statusEl.textContent=e.message)
element(card,'button','Allumer').onclick=()=>send(true)
element(card,'button','Éteindre').onclick=()=>send(false)
if(d.control==='ble'){
const input=element(card,'input','');input.type='color';input.ariaLabel='Couleur';input.onchange=()=>{send(input.value);input.blur()}
const slider=element(card,'input','');slider.type='range';slider.min=1;slider.max=100;slider.value=d.brightness||50;slider.ariaLabel='Luminosité';slider.onchange=()=>{send(+slider.value);slider.blur()}
}
}
}catch(e){statusEl.textContent=e.message;main.replaceChildren()}finally{pending=false}
}
async function start(){
if(code){const r=await call('pair',{code});token=r.token;localStorage.setItem('access',token)}
await refresh();setInterval(()=>{if(!document.hidden)refresh()},5000)
}
start().catch(e=>statusEl.textContent=e.message)
</script></html>`
