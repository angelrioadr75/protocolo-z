import React,{useCallback,useEffect,useRef,useState} from "react";
import{createRoot}from"react-dom/client";
import{AlertTriangle,ShieldAlert,Radio,Volume2,VolumeX,Maximize,Pause,Play,RotateCcw,LockKeyhole,CheckCircle2,Skull,Siren,Settings,Save,ArrowLeft,Delete,Check, X}from"lucide-react";
import"./style.css";

const GAME_SECONDS=45*60; // Duración inicial; la duración real se configura en modo organizador.
const DEFAULT_AUTH_CODE="241796";
const PADLOCK_CODE="2763";
const STORAGE_CODE="protocoloZAuthCodeV3";
const STORAGE_DURATION="ultimoRefugioGameMinutes";
const MIN_GAME_MINUTES=5;
const MAX_GAME_MINUTES=180;

function fmt(n){const s=Math.max(0,Math.ceil(n));return`${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`}

function App(){
 const [phase,setPhase]=useState("intro");
 const [preludeLeft,setPreludeLeft]=useState(24);
 const [gameMinutes,setGameMinutes]=useState(()=>{
  const saved=Number(localStorage.getItem(STORAGE_DURATION));
  return Number.isInteger(saved)&&saved>=MIN_GAME_MINUTES&&saved<=MAX_GAME_MINUTES?saved:45;
 });
 const gameSeconds=gameMinutes*60;
 const [remaining,setRemaining]=useState(()=>gameMinutes*60);
 const [soundOn,setSoundOn]=useState(true);
 const [authCode,setAuthCode]=useState(()=>localStorage.getItem(STORAGE_CODE)||DEFAULT_AUTH_CODE);
 const [entry,setEntry]=useState("");
 const [adminCode,setAdminCode]=useState(()=>localStorage.getItem(STORAGE_CODE)||DEFAULT_AUTH_CODE);
 const [adminMinutes,setAdminMinutes]=useState(()=>gameMinutes);
 const [modal,setModal]=useState("");
 const [notice,setNotice]=useState("");
 const [lastAlert,setLastAlert]=useState("");
 const [wakeSupported,setWakeSupported]=useState(false);
 const [showAdminHint,setShowAdminHint]=useState(false);
 const tapCount=useRef(0),tapTimer=useRef(null),deadline=useRef(null),timer=useRef(null),prelude=useRef(null),wake=useRef(null),audio=useRef(null),fired=useRef(new Set()),ambienceNodes=useRef([]),lastSecondBeep=useRef(-1),nextAmbientAt=useRef(0);

 const ensureAudio=useCallback(()=>{if(!audio.current){const C=window.AudioContext||window.webkitAudioContext;if(C)audio.current=new C()}if(audio.current?.state==="suspended")audio.current.resume()},[]);
 const tone=useCallback((freq=780,dur=.14,wave="square",vol=.04)=>{if(!soundOn)return;ensureAudio();const c=audio.current;if(!c)return;const o=c.createOscillator(),g=c.createGain();o.type=wave;o.frequency.value=freq;g.gain.setValueAtTime(vol,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+dur);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+dur)},[soundOn,ensureAudio]);
 const alarm=useCallback((urgent=false)=>{if(!soundOn)return;ensureAudio();const c=audio.current;if(!c)return;for(let i=0;i<(urgent?4:2);i++){const t=c.currentTime+i*(urgent?.23:.36),o=c.createOscillator(),g=c.createGain();o.type="sawtooth";o.frequency.setValueAtTime(urgent?950:700,t);o.frequency.exponentialRampToValueAtTime(urgent?480:420,t+.18);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(urgent?.075:.05,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.21);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+.22)}},[soundOn,ensureAudio]);

 const startAmbience=useCallback(()=>{
  if(!soundOn)return;
  ensureAudio();
  const c=audio.current;if(!c||ambienceNodes.current.length)return;
  // Refugio machinery hum: audible midrange harmonics plus a soft ventilation layer.
  const master=c.createGain();
  master.gain.setValueAtTime(0.0001,c.currentTime);
  master.gain.linearRampToValueAtTime(0.11,c.currentTime+1.2);
  master.connect(c.destination);
  const nodes=[];
  [[58,"sine",0.24],[116,"triangle",0.10],[174,"sawtooth",0.025],[232,"sine",0.035]].forEach(([freq,wave,level])=>{
    const osc=c.createOscillator(),gain=c.createGain();
    osc.type=wave;osc.frequency.value=freq;gain.gain.value=level;
    osc.connect(gain);gain.connect(master);osc.start();nodes.push(osc);
  });
  // Slow pulsing ventilation / generator rhythm.
  const lfo=c.createOscillator(),lfoGain=c.createGain();
  lfo.frequency.value=0.22;lfoGain.gain.value=0.025;
  lfo.connect(lfoGain);lfoGain.connect(master.gain);lfo.start();nodes.push(lfo);
  ambienceNodes.current=[...nodes,master];
 },[soundOn,ensureAudio]);
 const stopAmbience=useCallback(()=>{
  const c=audio.current;
  if(!c||!ambienceNodes.current.length){ambienceNodes.current=[];return}
  const nodes=[...ambienceNodes.current];
  const master=nodes[nodes.length-1];
  try{
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setTargetAtTime(0.0001,c.currentTime,0.2);
    nodes.slice(0,-1).forEach(node=>{try{node.stop(c.currentTime+0.8)}catch{}});
  }catch{}
  ambienceNodes.current=[];
 },[]);
 const radioBurst=useCallback((duration=0.45)=>{
  if(!soundOn)return;
  ensureAudio();
  const c=audio.current;if(!c)return;
  const length=Math.max(1,Math.floor(c.sampleRate*duration));
  const buffer=c.createBuffer(1,length,c.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
  const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
  source.buffer=buffer;filter.type="bandpass";filter.frequency.value=1450;filter.Q.value=0.8;
  gain.gain.setValueAtTime(0.0001,c.currentTime);
  gain.gain.linearRampToValueAtTime(0.13,c.currentTime+0.035);
  gain.gain.setTargetAtTime(0.0001,c.currentTime+duration*0.55,0.08);
  source.connect(filter);filter.connect(gain);gain.connect(c.destination);source.start();source.stop(c.currentTime+duration);
 },[soundOn,ensureAudio]);

 const zombieGroan=useCallback((intensity=1)=>{
  if(!soundOn)return;
  ensureAudio();const c=audio.current;if(!c)return;
  const now=c.currentTime;
  const osc=c.createOscillator(),filter=c.createBiquadFilter(),gain=c.createGain(),lfo=c.createOscillator(),lfoGain=c.createGain();
  osc.type="sawtooth";osc.frequency.setValueAtTime(92,now);osc.frequency.exponentialRampToValueAtTime(42,now+1.25);
  filter.type="lowpass";filter.frequency.value=430;filter.Q.value=2.2;
  lfo.frequency.value=5.5;lfoGain.gain.value=13; lfo.connect(lfoGain);lfoGain.connect(osc.frequency);
  gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(.10*intensity,now+.12);gain.gain.exponentialRampToValueAtTime(.0001,now+1.5);
  osc.connect(filter);filter.connect(gain);gain.connect(c.destination);osc.start(now);lfo.start(now);osc.stop(now+1.55);lfo.stop(now+1.55);
 },[soundOn,ensureAudio]);
 const doorKnock=useCallback((heavy=false)=>{
  if(!soundOn)return;
  ensureAudio();const c=audio.current;if(!c)return;
  const hits=heavy?4:2;
  for(let i=0;i<hits;i++){
   const t=c.currentTime+i*(heavy?.38:.62),osc=c.createOscillator(),gain=c.createGain(),filter=c.createBiquadFilter();
   osc.type="sine";osc.frequency.setValueAtTime(heavy?82:105,t);osc.frequency.exponentialRampToValueAtTime(heavy?34:48,t+.22);
   filter.type="lowpass";filter.frequency.value=180;
   gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(heavy?.42:.25,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.32);
   osc.connect(filter);filter.connect(gain);gain.connect(c.destination);osc.start(t);osc.stop(t+.34);
  }
 },[soundOn,ensureAudio]);

 const speak=useCallback((message)=>{
  if(!soundOn||!("speechSynthesis"in window))return;
  try{window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(message);utterance.lang="es-ES";utterance.rate=.88;utterance.pitch=.72;utterance.volume=.9;window.speechSynthesis.speak(utterance)}catch{}
 },[soundOn]);

 const requestWake=useCallback(async()=>{if(!("wakeLock"in navigator)){setWakeSupported(false);return}try{wake.current=await navigator.wakeLock.request("screen");setWakeSupported(true);wake.current.addEventListener("release",()=>setWakeSupported(false))}catch{setWakeSupported(false)}},[]);
 const releaseWake=useCallback(async()=>{try{await wake.current?.release()}catch{}wake.current=null},[]);
 useEffect(()=>{const v=()=>{if(document.visibilityState==="visible"&&phase==="running")requestWake()};document.addEventListener("visibilitychange",v);return()=>document.removeEventListener("visibilitychange",v)},[phase,requestWake]);
 useEffect(()=>{if(soundOn&&(phase==="prelude"||phase==="running"))startAmbience();else if(!soundOn)stopAmbience()},[soundOn,phase,startAmbience,stopAmbience]);

 const begin=()=>{ensureAudio();tone(520,.16);startAmbience();setPreludeLeft(24);setPhase("prelude");setEntry("");setNotice("");setLastAlert("");setRemaining(gameSeconds);fired.current=new Set();lastSecondBeep.current=-1;nextAmbientAt.current=Date.now()+75000+Math.random()*45000};

 useEffect(()=>{
  if(phase!=="prelude")return;
  if(preludeLeft===24){alarm(true);radioBurst(0.8);speak("Alerta biológica. Atención a todo el personal del refugio.")}
  if(preludeLeft===19){radioBurst(1.0);tone(420,.55,"sawtooth",.075);setNotice("SEÑAL DE EMERGENCIA DETECTADA");speak("Se ha confirmado un brote infeccioso en el sector cero siete.")}
  if(preludeLeft===13){radioBurst(.7);alarm(true);setNotice("PERÍMETRO DE SEGURIDAD ROTO");speak("Las unidades de contención han sido superadas. Los infectados avanzan hacia vuestra posición.")}
  if(preludeLeft===7){radioBurst(.35);doorKnock(true);tone(980,.2);setNotice("¡LOS INFECTADOS ESTÁN ENTRANDO!");speak("Intrusión inminente. Los infectados están llegando a las puertas del refugio.")}
 },[phase,preludeLeft,alarm,tone,radioBurst,doorKnock,speak]);

 useEffect(()=>{if(phase!=="prelude")return;prelude.current=setInterval(()=>setPreludeLeft(x=>{if(x<=1){clearInterval(prelude.current);setNotice("");setPhase("running");deadline.current=Date.now()+gameSeconds*1000;setRemaining(gameSeconds);requestWake();startAmbience();alarm(true);return 0}return x-1}),1000);return()=>clearInterval(prelude.current)},[phase,alarm,requestWake,startAmbience,gameSeconds]);
 useEffect(()=>{if(phase!=="running")return;startAmbience();timer.current=setInterval(()=>{const s=Math.max(0,Math.ceil((deadline.current-Date.now())/1000));setRemaining(s);[...new Set([Math.floor(gameMinutes*2/3),Math.floor(gameMinutes/3),10,5,1])].filter(m=>m>0&&m<gameMinutes).sort((a,b)=>b-a).forEach(m=>{const threshold=m*60;if(s<=threshold&&!fired.current.has(threshold)){fired.current.add(threshold);setLastAlert(`ATENCIÓN: ${m===1?"1 MINUTO":m+" MINUTOS"} RESTANTES`);alarm(m<=5)}});const threatMarks=[Math.max(1,Math.ceil(gameMinutes/3)),Math.max(1,Math.ceil(gameMinutes*2/9)),Math.max(1,Math.ceil(gameMinutes/9)),1];
 threatMarks.forEach((m,index)=>{const threshold=m*60;if(s<=threshold&&!fired.current.has("z"+threshold)){fired.current.add("z"+threshold);if(index===0){zombieGroan(.65);setLastAlert("RUIDOS DETECTADOS AL OTRO LADO DE LA PUERTA");}else if(index===1){doorKnock(false);zombieGroan(.85);setLastAlert("GOLPES DETECTADOS EN EL ACCESO EXTERIOR");}else if(index===2){doorKnock(true);alarm(true);setLastAlert("¡LOS INFECTADOS ESTÁN FORZANDO LA ENTRADA!");}else{doorKnock(true);zombieGroan(1.15);alarm(true);setLastAlert("¡INVASIÓN INMINENTE!");}}});
 if(Date.now()>=nextAmbientAt.current&&s>90){zombieGroan(.38+Math.random()*.22);if(Math.random()>.55)radioBurst(.22);nextAmbientAt.current=Date.now()+80000+Math.random()*65000;}if(s<=60&&s>0&&s%10===0&&lastSecondBeep.current!==s){lastSecondBeep.current=s;tone(s<=10?1150:850,.16,"square",s<=10?.075:.045)}if(s<=0){clearInterval(timer.current);setPhase("failed");releaseWake();stopAmbience();alarm(true);speak("Tiempo agotado. Los infectados han atravesado las puertas. El búnker ha caído.")}},200);return()=>clearInterval(timer.current)},[phase,alarm,releaseWake,startAmbience,stopAmbience,tone,speak,gameMinutes,zombieGroan,doorKnock,radioBurst]);

 const reset=()=>{clearInterval(timer.current);clearInterval(prelude.current);releaseWake();stopAmbience();if("speechSynthesis"in window)window.speechSynthesis.cancel();setPhase("intro");setRemaining(gameSeconds);setEntry("");setModal("");setNotice("");setLastAlert("");fired.current=new Set()};
 const pause=()=>{if(phase==="running"){const s=Math.max(0,Math.ceil((deadline.current-Date.now())/1000));setRemaining(s);setPhase("paused");releaseWake();tone(400)}else if(phase==="paused"){deadline.current=Date.now()+remaining*1000;setPhase("running");requestWake();tone(660)}};
 const enterDigit=(d)=>{if(entry.length<6){setEntry(x=>x+d);tone(620,.07)}};
 const verify=()=>{if(entry.length!==6)return;if(entry===authCode){clearInterval(timer.current);setPhase("success");setModal("unlocked");alarm(false);stopAmbience();releaseWake();speak("Autorización concedida. Almacén de emergencia desbloqueado. Recupera los suministros, superviviente. Buena suerte.")}else{setNotice("CÓDIGO INCORRECTO. ACCESO DENEGADO.");setEntry("");alarm(true)}};
 const saveAdmin=()=>{
  if(!/^\d{6}$/.test(adminCode)){setNotice("EL CÓDIGO DEBE TENER EXACTAMENTE 6 DÍGITOS.");return}
  if(!Number.isInteger(Number(adminMinutes))||Number(adminMinutes)<MIN_GAME_MINUTES||Number(adminMinutes)>MAX_GAME_MINUTES){setNotice(`LA DURACIÓN DEBE ESTAR ENTRE ${MIN_GAME_MINUTES} Y ${MAX_GAME_MINUTES} MINUTOS.`);return}
  localStorage.setItem(STORAGE_CODE,adminCode);
  localStorage.setItem(STORAGE_DURATION,String(Number(adminMinutes)));
  setAuthCode(adminCode);setGameMinutes(Number(adminMinutes));
  setNotice("CÓDIGO Y DURACIÓN DEL JUEGO GUARDADOS EN ESTE DISPOSITIVO.");tone(850,.18);
};
 const secretTap=()=>{tapCount.current+=1;clearTimeout(tapTimer.current);tapTimer.current=setTimeout(()=>{tapCount.current=0},1600);if(tapCount.current>=5){tapCount.current=0;setAdminCode(authCode);setAdminMinutes(gameMinutes);setNotice("");setModal("admin");tone(900,.1)}};
 const fullscreen=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen?.();else await document.exitFullscreen?.()}catch{}};
 const skipPrelude=()=>{clearInterval(prelude.current);setNotice("");setPhase("running");deadline.current=Date.now()+gameSeconds*1000;setRemaining(gameSeconds);requestWake();startAmbience();alarm(true)};
 const keypad=<div className="keypad">{["1","2","3","4","5","6","7","8","9","clear","0","back"].map(k=><button key={k} className={`key ${k==="clear"||k==="back"?"key-alt":""}`} onClick={()=>k==="clear"?setEntry(""):k==="back"?setEntry(x=>x.slice(0,-1)):enterDigit(k)}>{k==="clear"?"BORRAR":k==="back"?<Delete size={19}/>:k}</button>)}</div>;

 return <main className={`app phase-${phase} ${phase==="prelude"?(preludeLeft>19?"stage-alert":preludeLeft>13?"stage-radio":preludeLeft>7?"stage-lockdown":"stage-final"):""}`}>
 <div className="scanlines"/><header className="topbar"><button className="brand" onClick={secretTap} aria-label="Identificador del refugio"><span className="brand-mark"><ShieldAlert size={20}/></span><span>REFUGIO <b>07</b></span></button><div className="top-status"><i/> CONTENCIÓN {phase==="success"?"AUTORIZADA":phase==="failed"?"PERDIDA":"ACTIVA"}</div></header>
 {phase==="intro"&&<section className="center-screen"><div className="eyebrow"><i/> TRANSMISIÓN MILITAR · CANAL DE CONTENCIÓN</div><div className="warning-symbol"><AlertTriangle size={52}/></div><p className="classified">ALERTA BIOLÓGICA // CLASIFICACIÓN OMEGA</p><h1>PROTOCOLO Z<br/><em>ÚLTIMA ESPERANZA</em></h1><p className="intro-copy">BROTE INFECCIOSO CONFIRMADO EN EL SECTOR 07.<br/>LOS INFECTADOS SE APROXIMAN AL BÚNKER.</p><div className="mission-data"><div><small>BÚNKER</small><strong>07</strong></div><div><small>TIEMPO DE RESISTENCIA</small><strong>{fmt(gameSeconds)}</strong></div><div><small>AMENAZA</small><strong className="red-text">INFECTADOS</strong></div></div><button className="primary-button" onClick={begin}><Siren size={19}/> RECIBIR TRANSMISIÓN DE EMERGENCIA</button><p className="microcopy">LOS INFECTADOS SE ACERCAN · PREPÁRATE</p></section>}
 {phase==="prelude"&&<section className="center-screen"><div className="eyebrow"><Radio size={15}/> TRANSMISIÓN ENTRANTE · PRIORIDAD MÁXIMA</div><div className="transmission-box"><div className="transmission-top"><span>{preludeLeft>19?"ALERTA 01 / 04":preludeLeft>13?"COMUNICADO 02 / 04":preludeLeft>7?"CONTENCIÓN 03 / 04":"ÚLTIMA ALERTA 04 / 04"}</span><span className="signal">● RECIBIENDO</span></div><p className="classified">{preludeLeft>19?"ALERTA BIOLÓGICA":preludeLeft>13?"COMUNICADO MILITAR":preludeLeft>7?"BÚNKER COMPROMETIDO":"INVASIÓN INMINENTE"}</p><h2 key={preludeLeft>19?"a":preludeLeft>13?"b":preludeLeft>7?"c":"d"}>{preludeLeft>19?"BROTE INFECCIOSO CONFIRMADO":preludeLeft>13?"PERÍMETRO DE SEGURIDAD ROTO":preludeLeft>7?"LOS INFECTADOS SE APROXIMAN":`RESISTENCIA ESTIMADA: ${gameMinutes} MINUTOS`}</h2><p>{preludeLeft>19?"Atención a todo el personal. Se confirma un brote infeccioso en el sector 07. Permanezcan dentro del refugio.":preludeLeft>13?"Las unidades de contención han sido superadas. Se ha perdido el contacto con los equipos de evacuación. Los infectados avanzan hacia vuestra posición.":preludeLeft>7?"Movimiento detectado en los accesos exteriores. Las puertas no resistirán mucho más. Se requiere autorización para abrir el almacén.":"Consigue los seis dígitos, abre el almacén y recoge los víveres. ¡Sal antes de que entren!"}</p><div className="transmission-lines"><i/><i/><i/><i/><i/></div></div><div className="prelude-count">00:{String(preludeLeft).padStart(2,"0")}</div><p className="microcopy">{notice||"LOS INFECTADOS SE ACERCAN AL BÚNKER"}</p><button className="text-button" onClick={skipPrelude}>OMITIR COMUNICADO</button></section>}
 {(phase==="running"||phase==="paused")&&<section className="timer-screen"><div className="eyebrow"><i/> BÚNKER 07 · CONTENCIÓN DE INFECTADOS</div><div className="timer-label">{phase==="paused"?"CONTENCIÓN EN PAUSA":"TIEMPO HASTA LA INVASIÓN"}</div><div className="timer">{fmt(remaining)}</div><div className="timer-subtitle">{remaining<=300?"⚠ ¡LOS INFECTADOS ESTÁN ENTRANDO!":"PERÍMETRO BAJO PRESIÓN · PUERTAS RESISTIENDO"}</div><div className="progress-track"><div className="progress-fill" style={{width:`${remaining/gameSeconds*100}%`}}/></div><div className="status-grid"><div><small>BÚNKER</small><strong>07</strong></div><div><small>PERÍMETRO</small><strong className="red-text">ROTO</strong></div><div><small>PUERTAS</small><strong className="red-text">{remaining<=300?"CRÍTICO":"RESISTIENDO"}</strong></div></div>{lastAlert&&<div className="alert-strip"><AlertTriangle size={15}/>{lastAlert}</div>}
 <div className="caesar-clue"><div className="clue-heading"><Radio size={15}/> INTERCEPCIÓN MILITAR — ARCHIVO 001</div><p>El sistema de comunicaciones ha sido alterado.</p><p>El enemigo ha desplazado las letras de nuestro mensaje.</p><p>Por suerte, el antiguo comandante dejó escrita esta instrucción:</p><blockquote>«Julio César siempre estuvo tres pasos por delante de sus enemigos. Para encontrar la verdad, tendrás que desandar sus pasos».</blockquote><div className="cipher-label">MENSAJE INTERCEPTADO</div><div className="cipher-text">VRID</div><p className="clue-instruction">Descifra el mensaje y encuentra el siguiente paquete.</p></div><div className="auth-panel"><p className="classified">TERMINAL DE APERTURA DEL ALMACÉN</p><h2>INTRODUCE EL CÓDIGO DE AUTORIZACIÓN</h2><div className="slots">{Array.from({length:6},(_,i)=><div key={i} className={entry.length===i?"slot active": "slot"}>{entry[i]||"_"}</div>)}</div>{keypad}<button className="verify-button" disabled={entry.length!==6} onClick={verify}><LockKeyhole size={17}/> DESBLOQUEAR ALMACÉN</button>{notice&&<p className="error-message">{notice}</p>}</div>
 <div className="controls"><button className="control-button main-control" onClick={pause}>{phase==="paused"?<Play/>:<Pause/>}<span>{phase==="paused"?"CONTINUAR":"PAUSAR"}</span></button><button className="control-button" onClick={()=>{setSoundOn(x=>!x);if(!soundOn){ensureAudio();tone(700)}}}>{soundOn?<Volume2/>:<VolumeX/>}<span>SONIDO</span></button><button className="control-button" onClick={fullscreen}><Maximize/><span>PANTALLA</span></button></div><button className="reset-link" onClick={()=>{if(confirm("¿Reiniciar toda la misión?"))reset()}}><RotateCcw size={13}/> REINICIAR SUPERVIVENCIA</button>{wakeSupported&&<p className="wake-note">PANTALLA ACTIVA · BLOQUEO AUTOMÁTICO SUSPENDIDO</p>}</section>}
 {phase==="success"&&<section className="center-screen outcome"><CheckCircle2 size={66} className="green-icon"/><p className="classified">AUTORIZACIÓN ACEPTADA · BÚNKER 07</p><h1>ALMACÉN<br/><em>DESBLOQUEADO</em></h1><div className="outcome-stamp">MISIÓN COMPLETADA</div><p>Los suministros están a tu alcance.<br/>Recupéralos y escapa antes de que lleguen más infectados.</p><div className="padlock-reveal"><small>CÓDIGO DEL CANDADO</small><strong>2763</strong><span>RECUPERA LOS SUMINISTROS Y ESCAPA</span></div><button className="primary-button" onClick={reset}><RotateCcw size={18}/> VOLVER AL INICIO</button></section>}
 {phase==="failed"&&<section className="center-screen outcome"><Skull size={66} className="red-icon"/><p className="classified">BÚNKER INVADIDO · SECTOR 07</p><h1>REFUGIO<br/><em>COMPROMETIDO</em></h1><div className="outcome-stamp">BÚNKER INVADIDO</div><p>Los infectados han atravesado las puertas.<br/>La última línea de defensa ha caído.</p><button className="primary-button" onClick={reset}><RotateCcw size={18}/> REINICIAR SIMULACIÓN</button></section>}
 {modal==="unlocked"&&<div className="modal-backdrop"><div className="result-modal"><CheckCircle2 size={54} className="green-icon"/><p className="classified">AUTORIZACIÓN CONCEDIDA</p><h2>ALMACÉN DE EMERGENCIA<br/>DESBLOQUEADO</h2><p>Autorización aceptada. Los suministros están disponibles.</p><div className="padlock-reveal"><small>CÓDIGO DEL CANDADO</small><strong>{PADLOCK_CODE}</strong><span>ABRE EL CANDADO Y RECUPERA LOS SUMINISTROS</span></div><button className="primary-button" onClick={()=>{setModal("");setPhase("success")}}><Check size={18}/> CONTINUAR</button></div></div>}
 {modal==="admin"&&<div className="modal-backdrop"><div className="admin-modal"><button className="close-modal" onClick={()=>setModal("")}><X size={20}/></button><div className="admin-title"><Settings size={22}/><div><p className="classified">ACCESO RESTRINGIDO</p><h2>MODO ORGANIZADOR</h2></div></div><p className="admin-copy">Configura el código de autorización que tendrá que descubrir el jugador. Debe contener exactamente seis cifras.</p><label htmlFor="admin-code">CÓDIGO SECRETO DE 6 DÍGITOS</label><input id="admin-code" className="admin-input" inputMode="numeric" maxLength="6" value={adminCode} onChange={e=>{setAdminCode(e.target.value.replace(/\D/g,"").slice(0,6));setNotice("")}} placeholder="000000"/><div className="admin-slots">{Array.from({length:6},(_,i)=><span key={i}>{adminCode[i]||"_"}</span>)}</div>
 <label htmlFor="admin-duration">DURACIÓN DEL JUEGO (MINUTOS)</label>
 <div className="duration-control"><button type="button" className="duration-step" onClick={()=>setAdminMinutes(v=>Math.max(MIN_GAME_MINUTES,Number(v)-5))}>−</button><input id="admin-duration" className="duration-input" type="number" inputMode="numeric" min={MIN_GAME_MINUTES} max={MAX_GAME_MINUTES} step="1" value={adminMinutes} onChange={e=>setAdminMinutes(e.target.value===""?"":Math.max(MIN_GAME_MINUTES,Math.min(MAX_GAME_MINUTES,Number(e.target.value))))}/><span>MIN</span><button type="button" className="duration-step" onClick={()=>setAdminMinutes(v=>Math.min(MAX_GAME_MINUTES,Number(v)+5))}>+</button></div>
 <p className="duration-help">Por defecto: 45 minutos. Puedes elegir entre 5 y 180 minutos.</p>
 {notice&&<p className="admin-notice">{notice}</p>}<button className="primary-button save-button" disabled={!/^\d{6}$/.test(adminCode)} onClick={saveAdmin}><Save size={17}/> GUARDAR CÓDIGO</button><p className="admin-foot">El código y la duración se guardan en este dispositivo. El candado permanece en 2763.</p><button className="text-button" onClick={()=>setModal("")}><ArrowLeft size={14}/> VOLVER A LA CONSOLA</button></div></div>}
 <footer className="footer"><span>COMANDO DE CONTENCIÓN · BÚNKER 07</span><span>NO ABRA LAS PUERTAS EXTERIORES</span></footer>
 </main>
}
createRoot(document.getElementById("root")).render(<App/>);
if("serviceWorker"in navigator&&import.meta.env.PROD)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
