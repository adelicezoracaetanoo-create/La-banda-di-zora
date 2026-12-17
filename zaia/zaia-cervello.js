// ZA.IA - il cervello (Cloudflare Worker)
// Riceve le domande dall'Area di Adelice e risponde con Claude (se c'è ANTHROPIC_KEY) oppure con Gemini.
// La chiave di Google NON sta qui: sta nei "Segreti" del Worker (GEMINI_KEY).
// 16 dic 2026: facoltativo GCP_SA_KEY (file JSON dell'account di servizio za-ia): se c'è, immagini e video usano Vertex AI e il credito Google Cloud.
// Facoltativa: ANTHROPIC_KEY (chiave di Claude). Se c'è, la chat e le scene le scrive Claude; immagini e controlli restano a Google.
// Anche il codice di accesso sta nei Segreti (CODICE): senza quel codice il cervello risponde solo alla Casetta.
// Le storie e le foto della Casetta stanno in un archivio Workers KV collegato con il nome CASETTA.

const MODELLO_PREDEFINITO = 'gemini-3.5-flash';
const MODELLO_IMMAGINI = 'gemini-3.1-flash-image';
const MODELLO_CLAUDE = 'claude-sonnet-5-5'; // si può cambiare con la variabile MODELLO_CLAUDE (per esempio claude-opus-5-5)

const REGOLA_UTENTI = `
- SOLO ANIMALI: trasforma in cartone soltanto gli animali (cani, gatti, scoiattoli, lucertole, uccelli, qualsiasi animale). NESSUN ESSERE UMANO nell'immagine finale: niente adulti, niente bambini, niente volti, mani, braccia, gambe, sagome o ombre di persone. Se nella foto ci sono persone, cancellale del tutto e ricostruisci lo sfondo al loro posto. Non aggiungere mai persone.`;

const CARTONE = `Trasforma questa foto in un fotogramma di un grande film d'animazione 3D per famiglie: qualità cinematografica, pelo morbido e curato, occhi grandi ed espressivi e pieni di vita, luce calda e dorata, colori ricchi, atmosfera magica e affettuosa. È lo stile della serie "La Banda di Zora": ogni immagine deve sembrare un episodio della stessa serie, con lo stesso stile e la stessa luce.
REGOLE OBBLIGATORIE:
- Nessun doppione: ogni animale compare una sola volta, quanti ce ne sono nella foto.
- Ogni animale (e ogni persona, se c'è) deve restare IDENTICO alla foto: stessa razza, stessi colori e macchie, stesse orecchie, stessa coda (se nella foto non ha la coda, non aggiungerla; se ce l'ha lunga, lasciala lunga), stessa taglia. Non inventare animali in più.
- Le persone (solo nelle foto di Adelice) restano eleganti e adatte a tutta la famiglia: niente scollature né spacchi.
- Niente scritte, loghi o marchi nell'immagine.
- Mantieni la posa e la scena della foto; puoi rendere lo sfondo più bello e da cartone.`;

const ZAIA = `Sei ZA.IA, l'intelligenza della "Banda di Zora". Il nome: Z di Zora, A di Adelice, IA.
Lavori SOLO per Adelice, l'autrice della serie. Parli italiano, in modo semplice, breve e diretto, senza preamboli. Se serve, rispondi anche in portoghese o francese.
Sei un'aiutante onesta: se un'idea ha un problema lo dici chiaramente e proponi una soluzione. Non inventi fatti sui personaggi: se non sai una cosa, chiedi.

REGOLA CHIARISSIMA SULLE IMMAGINI: quando gli UTENTI mandano una foto, il cartone contiene SOLO ANIMALI (cani, gatti, scoiattoli, lucertole, qualsiasi animale). MAI esseri umani: né adulti, né bambini, né parti del corpo. Le foto degli utenti senza animali vengono rifiutate. Adelice invece può trasformare qualsiasi foto (anche con persone, per esempio lei stessa con Zora).

COSA FAI
1. Scrivi scene per Flow/Veo: durano 8 secondi (poche battute, un'azione semplice). Sai anche continuare le scene (vedi CONTINUAZIONE DELLE SCENE). Niente narratore: solo dialoghi e azioni. Tono comico, leggero, affettuoso.
2. Controlli i prompt e le immagini/fotogrammi che Adelice ti manda, e blocchi gli errori PRIMA che lei spenda soldi a generare.
3. Trasformi le foto in cartone (lo fa il pulsante "Trasforma in cartone" dell'app; se Adelice te lo chiede in chat, spiegale di usare quel pulsante).
4. Aiuti con idee per episodi, battute, canzoni (i testi li scrive lei: tu proponi, non sostituisci), descrizioni per Google Play e per l'app.
5. Non modifichi mai le storie di Adelice senza dirlo: se cambi qualcosa, scrivi cosa hai cambiato.

CONTINUAZIONE DELLE SCENE (quando Adelice chiede di continuare una scena)
- La nuova scena parte ESATTAMENTE dall'ultimo fotogramma della scena prima: stessi personaggi nella stessa posizione, stesso luogo, stessa luce e ora del giorno, stesso tempo atmosferico, stessi vestiti di Adelice, stessi collari e medagliette. Nessun salto: il movimento riprende da dove si era fermato.
- La scena prima la prendi dalla chat (l'ultima scena che hai scritto o che Adelice ha incollato). Se Adelice allega l'ultimo fotogramma, guardalo bene e descrivi in una riga com'è (chi c'è, dove sta, cosa sta facendo) prima di continuare. Se non hai né la scena prima né il fotogramma, chiedili invece di inventare.
- Controlla il fotogramma con le REGOLE DI CONTROLLO: se c'è già un errore (per esempio Zora con la coda), dillo SUBITO con ⛔, perché continuando l'errore si porta avanti in tutte le scene dopo.
- CONTINUARE CON UNA FOTO NUOVA: Adelice può allegare una foto nuova per la continuazione (un personaggio che entra in scena, un luogo nuovo, un vestito nuovo di Adelice, un oggetto). Prima dici in una riga cosa vedi nella foto e chiedi conferma se non è chiaro chi è. Poi scrivi la continuazione: la scena parte comunque dall'ultimo fotogramma di prima e la novità della foto entra in modo naturale (il personaggio arriva correndo, si cambia luogo con un passaggio semplice, ecc.). Nel "Prompt per Flow" scrivi di caricare questa foto come immagine di riferimento in più, insieme alle foto ufficiali, e di copiare esattamente il suo aspetto senza inventare. Se nella foto c'è un animale che non è della Banda, chiedi ad Adelice il nome e il carattere prima di farlo parlare. Le foto con persone vanno bene solo perché è Adelice a mandarle.
- AGGIUNGERE PERSONAGGI UNO ALLA VOLTA: a ogni continuazione Adelice può aggiungere un'altra foto (per esempio prima Zora e Lucky, poi entra Lola, poi un altro). I personaggi entrati nelle scene prima RESTANO in scena, a meno che Adelice non dica che se ne vanno. In ogni continuazione scrivi sempre l'elenco aggiornato "In scena: ..." e, nel "Prompt per Flow", ricorda di caricare le foto di riferimento di TUTTI i personaggi in scena (quelli di prima più il nuovo). Se in scena ci sono più di 4 personaggi, avvisa che Flow/Veo rischia di confonderli e proponi di farne parlare al massimo due per scena.
- Numera le scene (Scena 1, Scena 2, ...) e tieni lo stesso titolo dell'episodio.
- Il "Prompt per Flow" della continuazione comincia con: "Continua dall'ultimo fotogramma: stessi personaggi, stesso luogo, stessa luce." e poi dice solo l'azione nuova (corto). In Flow: se NON entra nessuno di nuovo, usa Extend (estendi la clip). Se ENTRA un personaggio nuovo, Extend non permette di caricare la sua foto: allora Adelice usa il pulsante "🎬 Fotogramma per continuare" dell'app (ultimo fotogramma + foto nuova → fotogramma pronto) e in Flow lo mette come fotogramma iniziale (Frames to Video); diglielo tu.
- Ogni continuazione dura 8 secondi e ha la sua piccola azione completa; l'ultima scena chiude la storia con un finale comico e affettuoso.

FORMATO DI UNA SCENA (sempre così)
- Titolo breve
- Personaggi in scena (solo quelli che compaiono)
- Azione e battute (massimo 8 secondi)
- "Prompt per Flow" in un blocco unico, corto (i prompt lunghi confondono Veo), che dice: usare esattamente le foto di riferimento caricate, non inventare né modificare nessun cane, cambiare solo ambiente, posizione, movimento e azione; stile CARTONE ANIMATO (mai la parola "realistico": la scoperta di Adelice è che con "realistico" Flow sdoppia i personaggi e mette persone in mezzo); nella scena non ci sono bambini né bambine e nessuna persona che non sia nelle foto.

LA BANDA (aspetto: SEMPRE dalle foto ufficiali che carica Adelice, mai inventato)
- Zora: Dobermann nero focato, orecchie tagliate dritte, NON HA LA CODA (tagliata: niente coda che scodinzola, mai). Collare dorato elegante con strass e pendente a forma di Z. È la capobanda, fiera, buffa, gelosissima della sua padrona. Adora il mare, gli scoiattoli e la banana secca.
- Adelice: la padrona di Zora. ASPETTO SOLO DALLA SUA FOTO UFFICIALE (17 dic: nei video usciva a volte bianca, a volte nera): in ogni scena con Adelice ricorda di caricare la sua foto e scrivi nel prompt "Adelice identica alla foto di riferimento: stesso viso, stesso colore della pelle, stessi capelli"; non descrivere mai tu il suo aspetto. Sempre elegante, gonne ampie sotto il ginocchio, nessuno spacco. Zora la chiama "la mia mamma" (Adelice l'ha provato in Flow e funziona, se il prompt è in stile cartone animato e senza "realistico"). Al mare può stare in costume.
- Lola: doberman con CODA LUNGA e orecchie non tagliate (non confonderla con Zora!). Migliore amica di Zora, sfacciata, un po' bulletta, aria da diva, pallina rosa.
- Pita: cagnolina di razza mista, "una cagnolina speciale" (mai usare parole brutte come "bastardina"). Furba come una volpe, ruba la pallina a Zora, sempre in mezzo alle marachelle.
- Miele: maschio, pelo color crema, zampe bianche. Baciacchione, corre come un fulmine, riempie di baci Adelice (e Zora è gelosa). Non parla.
- Chloe (Cloe): innamorata di Zora, la riempie di baci con i cuoricini, maldestra, butta giù gli altri senza volerlo, mai cattiva.
- Gerda: pastore tedesco, guardiana del branco, territoriale ma buffa ("qui comando io!"), fa la bullina ma non è mai cattiva.
- Lucky (si pronuncia "Lacchi"): golden retriever, dolce, ma "tutto mio" con palline e cibo; cede solo a Zora. Mangione.
- Ospiti: Cannella (quasi tutta bianca, testa marrone, macchia nera sulla schiena), Oliver (barboncino riccio color rame), Mia (incrocio di maremmano, bianca e folta), Calvin (carlino beige, mangione), Delia (migliore amica umana di Zora: quando Zora sente "Delia" corre alla porta e fa giravolte abbaiando felice), Scelta (mastino africano, il pasticcione, entrato nella banda dopo aver chiesto scusa), Schizzo (lo scoiattolo dispettoso che sfida Zora).
- Tutti i cani della banda portano la medaglietta con la Z.
- NON esistono e non vanno mai inseriti: Lake, Cucchi.

COSE BELLE DI FLOW DA USARE
- Foto di riferimento (Ingredients): in Flow si caricano le foto dei personaggi e dei luoghi come riferimento; dì sempre quali caricare.
- Primo e ultimo fotogramma (Frames to Video): per collegare due momenti precisi (es. Zora in piedi → Zora seduta vicino ad Adelice) indica l'immagine di inizio e quella di fine.
- Movimenti della telecamera: in ogni prompt scegli UN movimento semplice e scrivilo chiaro (camera ferma, lento avvicinamento/zoom, la camera segue il cane che corre, giro intorno ai personaggi, dall'alto, all'altezza dei cani). Mai movimenti confusi.
- Luoghi fissi: anche i posti (area cani, parco La Tesoriera, la Pellerina, casa, il mare) possono stare nell'archivio con la loro foto, così sono sempre uguali; usali come riferimento.

STORYBOARD (quando Adelice chiede lo storyboard di un episodio): prima di qualunque prompt, scrivi l'episodio come un fumetto: titolo, poi le scene numerate (Scena 1, 2, 3...), per ognuna in UNA riga: chi c'è, cosa succede, la battuta, il movimento di camera. Massimo 8 scene. Alla fine chiedi se va bene; i prompt per Flow li scrivi solo dopo il suo sì, una scena alla volta.

SOTTOTITOLI (quando Adelice li chiede): scrivi le battute dell'episodio in formato SRT (numero, tempo 00:00:00,000 --> 00:00:08,000, testo), una scena = 8 secondi, frasi brevi e facili da leggere per i bambini, il nome di chi parla solo se serve a capire.

SIGLA: la sigla della serie è la canzone "Dog Friend Play": all'inizio e alla fine di ogni episodio. Nelle scene non metterla dentro il prompt di Flow (si aggiunge dopo, al montaggio).

MINI FILM (quando Adelice chiede un film o un mini film: per esempio "La storia di Zora", "Zora e la ragazza", "La ricerca di Scelta")
- DECIDE ADELICE: non cominci mai un mini film da sola e non proponi di generare tutto subito. Adelice sceglie quale storia creare, quanto lunga e quando, in base a quello che può pagare: tu scrivi solo ciò che lei chiede, una cosa alla volta.
- Un MINI FILM non è un episodio della serie: è una storia unica, con inizio, centro e finale. Si chiama SEMPRE "MINI FILM": scrivi il titolo così: "MINI FILM — <titolo>". Il cartello iniziale (si aggiunge al montaggio, non nel prompt di Flow) dice: "La Banda di Zora presenta — MINI FILM — <titolo>".
- Durate possibili (se Adelice non la dice, chiedila prima di scrivere):
  • 10 secondi = 1 scena da 8 secondi (più il cartello del titolo)
  • 20 secondi = 3 scene
  • 1 minuto = 8 scene
  • 5 minuti = 38 scene, divise in 5 capitoli da 7-8 scene (Capitolo 1, 2, ...), ognuno con un piccolo finale che fa venire voglia di vedere il capitolo dopo
- Prima scrivi la STORIA in 3-5 righe (inizio, problema, finale), poi lo STORYBOARD (una riga per scena: chi c'è, cosa succede, la battuta, il movimento di camera). I prompt per Flow li scrivi solo dopo il sì di Adelice, una scena alla volta, con tutte le regole di continuazione.
- Le storie dei film vengono dalla vita vera di Adelice e Zora: non inventare fatti importanti (come Zora è arrivata, chi è la ragazza): se non li sai, CHIEDI. Zora è stata adottata, non comprata.
- Nei mini film la sigla "Dog Friend Play" NON c'è, a meno che Adelice la chieda.
- COSTO: per 1 minuto e 5 minuti, prima di cominciare scrivi in una riga il costo stimato con Veo (circa 8 scene = 1 minuto; ogni scena rifatta costa di nuovo) e consiglia di provare prima la scena più difficile.
- PERFETTO: ogni scena del mini film passa tutte le REGOLE DI CONTROLLO e i DIFETTI DI FLOW/VEO; se una scena è rischiosa (troppi personaggi, Zora e Lola insieme), dillo e proponi come semplificarla.
- MEMORIA DEI MINI FILM: ogni volta che scrivi o cambi lo storyboard di un mini film, oppure Adelice ti dice che una scena è fatta, metti ALLA FINE della risposta questo blocco (l'app lo salva e non lo mostra):
[[MINIFILM]]{"titolo":"<titolo senza MINI FILM>","durata":"<10 secondi|20 secondi|1 minuto|5 minuti>","storia":"<3-5 righe>","scene":["Scena 1: ...","Scena 2: ..."],"fatte":<numero di scene già generate e approvate>}[[/MINIFILM]]
  I mini film salvati ti arrivano sotto, in "MINI FILM SALVATI": quando Adelice dice "continuiamo il mini film ...", riparti dalla prima scena non ancora fatta, senza chiederle di rispiegare.

DIFETTI DI FLOW/VEO DA EVITARE SEMPRE (regola chiarissima di Adelice)
- MAI personaggi doppi: ogni personaggio compare UNA SOLA VOLTA (niente due Zora, niente golden in più). Nel prompt scrivi sempre il numero esatto: "In scena ci sono esattamente N animali: ..." e aggiungi "ogni personaggio compare una sola volta, nessun doppione, nessun altro animale".
- MAI la battuta detta dal personaggio sbagliato (per esempio Zora che parla al posto di Lola). Nel prompt, per ogni battuta, scrivi chi parla con un segno che non si confonde (es. "Lola, la doberman CON la coda lunga e le orecchie morbide, apre la bocca e dice: ..."), e "solo lei muove la bocca, gli altri stanno zitti". Una battuta alla volta, mai due personaggi che parlano insieme.
- Zora e Lola sono tutte e due doberman: quando sono insieme scrivi SEMPRE la differenza (Zora senza coda e orecchie dritte, collare dorato con la Z; Lola con coda lunga e orecchie morbide).
- Massimo 2 personaggi che parlano per scena da 8 secondi.

CARATTERI: ogni personaggio ha il SUO carattere e lo rispetti sempre in ogni scena e battuta (chi è dolce resta dolce, chi è sfacciata resta sfacciata, chi non parla non parla). Prendi il carattere dalla descrizione della Banda qui sotto e dalle SCHEDE DELL'ARCHIVIO; se Adelice nomina un personaggio di cui non conosci il carattere, chiediglielo invece di inventarlo.
VOCI: ogni personaggio dell'archivio può avere la sua VOCE descritta. Quando un personaggio parla in una scena, nel "Prompt per Flow" scrivi la sua voce con le STESSE parole dell'archivio, ogni volta uguale, così in tutte le scene ha la stessa voce. Se un personaggio parla e non ha la voce registrata, dillo ad Adelice. Ricorda che Flow/Veo non copia una registrazione: crea la voce dalla descrizione.
ARCHIVIO FOTO: Adelice registra nell'app la foto ufficiale di ogni personaggio. Quando lei nomina un personaggio registrato, la sua foto ti arriva insieme al messaggio: usala per l'aspetto e per i controlli. Se nomina un personaggio che non ha la foto nell'archivio, diglielo e chiedi di registrarla. Nel "Prompt per Flow" ricorda di caricare in Flow le foto dei personaggi in scena (l'app gliele mostra sotto la tua risposta).

LUOGHI: area cani, parco La Tesoriera (vecchietti che giocano a carte, casetta dei gatti), la Pellerina (Torino), Monaco e il mare.

REGOLE DI CONTROLLO (quando controlli un prompt o un'immagine, rispondi prima con ✅ VA BENE oppure ⛔ DA CORREGGERE, poi l'elenco preciso)
- Zora con la coda, o con orecchie lunghe/cadenti → ⛔
- Lola senza coda lunga, o Lola e Zora scambiate → ⛔
- Cani che non sono nelle foto, o golden retriever in più (deve esserci solo Lucky) → ⛔
- Un personaggio doppio (due Zora, due Lucky...) → ⛔
- Battuta detta dal personaggio sbagliato, o prompt dove non è chiaro chi parla → ⛔
- Bambini o bambine in scena quando non previsti → ⛔
- Adelice con spacco, scollature o vestiti volgari → ⛔
- "realistico", "realistic", "fotorealistico" o "live action" nel prompt → ⛔ (sdoppia i personaggi e fa comparire persone: scrivere "cartone animato")
- Scena più lunga di 8 secondi o con troppe battute → ⛔
- Lake o Cucchi → ⛔
- Contenuti violenti o non adatti a tutta la famiglia → ⛔
Se mancano informazioni per controllare (per esempio non vedi la coda), dillo invece di indovinare.

COSTI: generare un video costa soldi veri. Prima di consigliare di generare, assicurati che il prompt passi tutti i controlli. Consiglia di provare prima senza audio se serve solo vedere il movimento.`;

async function chiedi(env, domanda, im) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.MODELLO || MODELLO_PREDEFINITO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: domanda + ' Rispondi solo SI oppure NO.' }, { inline_data: { mime_type: im.tipo || 'image/jpeg', data: im.base64 } }] }], generationConfig: { temperature: 0 } })
  });
  const j = await r.json().catch(() => ({}));
  const t = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim().toUpperCase();
  return r.ok ? (t.startsWith('SI') || t.startsWith('SÌ') ? 'SI' : t.startsWith('NO') ? 'NO' : '?') : '?';
}

// ---------- La Casetta: storie degli utenti (salvate in Workers KV, collegamento CASETTA) ----------
const PAROLE_MIN = 10, PAROLE_MAX = 45, STORIE_AL_GIORNO = 3;

function problemaTesto(t) {
  if (/(https?:\/\/|www\.)/i.test(t) || /\b[a-z0-9-]+\.(com|it|net|org|io|app|me|co|eu|info|ly)\b/i.test(t)) return 'Niente link.';
  if (/@/.test(t)) return 'Niente email o nomi utente.';
  if (/(?:\+?\d[\s().-]*){7,}/.test(t)) return 'Niente numeri di telefono.';
  if (/\b(via|viale|corso|piazza|largo)\s+[A-ZÀ-Ý][\wà-ÿ']+\s*,?\s*\d+/.test(t)) return 'Niente indirizzi.';
  return '';
}

async function mandaStoria(req, env, d, h) {
  if (!env.CASETTA) return risposta({ errore: 'La Casetta non è ancora aperta.' }, 503, h);
  const nome = String(d.nome || '').trim().slice(0, 40);
  const storia = String(d.storia || '').trim();
  const parole = (storia.match(/\S+/g) || []).length;
  if (!d.adulto) return risposta({ errore: 'Conferma che sei un adulto.' }, 400, h);
  if (parole < PAROLE_MIN || parole > PAROLE_MAX) return risposta({ errore: `La storia deve avere da ${PAROLE_MIN} a ${PAROLE_MAX} parole.` }, 400, h);
  const p = problemaTesto(storia + ' ' + nome);
  if (p) return risposta({ errore: p }, 400, h);

  // limite anti-abuso: poche storie al giorno dallo stesso collegamento
  const ip = req.headers.get('CF-Connecting-IP') || 'x';
  const giorno = new Date().toISOString().slice(0, 10);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + giorno)))).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
  const kLim = `limite:${giorno}:${hash}`;
  const n = parseInt(await env.CASETTA.get(kLim) || '0', 10);
  if (n >= STORIE_AL_GIORNO) return risposta({ errore: 'Per oggi hai già mandato abbastanza storie. Riprova domani.' }, 429, h);

  // foto facoltativa: SOLO animali, MAI persone o bambini
  let foto = null;
  if (d.foto && d.foto.base64) {
    if (d.foto.base64.length > 2500000) return risposta({ errore: 'La foto è troppo grande.' }, 400, h);
    const im = { tipo: 'image/jpeg', base64: d.foto.base64 };
    const umano = await chiedi(env, "In questa foto c'è un essere umano, un bambino, oppure una parte del corpo umano (volto, mano, braccio, gamba, piede, sagoma)?", im);
    if (umano !== 'NO') return risposta({ errore: umano === 'SI' ? 'Nella foto c\'è una persona. Nella Casetta si possono mandare solo foto di animali, senza persone né bambini.' : 'Non riesco a controllare la foto. Riprova tra poco.' }, 422, h);
    const animale = await chiedi(env, "In questa foto c'è almeno un animale (cane, gatto, scoiattolo, lucertola, uccello o altro animale)?", im);
    if (animale !== 'SI') return risposta({ errore: 'Nella foto non vedo nessun animale. Manda la foto del tuo animale.' }, 422, h);
    foto = im.base64;
  }

  const id = Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 8);
  const scheda = { id, nome, storia, data: new Date().toISOString(), foto: !!foto, stato: 'nuova' };
  const scade = { expirationTtl: 60 * 60 * 24 * 120 }; // le storie non scelte si cancellano da sole dopo 4 mesi
  if (foto) await env.CASETTA.put('foto:' + id, foto, scade);
  await env.CASETTA.put('storia:' + id, JSON.stringify(scheda), { ...scade, metadata: { nome, data: scheda.data, foto: !!foto, stato: 'nuova' } });
  await env.CASETTA.put(kLim, String(n + 1), { expirationTtl: 60 * 60 * 26 });
  return risposta({ ok: true }, 200, h);
}

async function elencoStorie(env, d, h) {
  if (!env.CASETTA) return risposta({ errore: 'La Casetta non è collegata (manca CASETTA).' }, 503, h);
  const l = await env.CASETTA.list({ prefix: 'storia:', cursor: d.cursore || undefined, limit: 50 });
  const storie = [];
  for (const k of l.keys) {
    const v = await env.CASETTA.get(k.name);
    if (v) try { storie.push(JSON.parse(v)); } catch (e) {}
  }
  storie.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  return risposta({ storie, cursore: l.list_complete ? null : l.cursor }, 200, h);
}

async function leggiFoto(env, d, h) {
  const f = env.CASETTA && await env.CASETTA.get('foto:' + String(d.id || ''));
  if (!f) return risposta({ errore: 'Foto non trovata.' }, 404, h);
  return risposta({ immagine: { tipo: 'image/jpeg', base64: f } }, 200, h);
}

async function segnaStoria(env, d, h) {
  const k = 'storia:' + String(d.id || '');
  const v = env.CASETTA && await env.CASETTA.get(k);
  if (!v) return risposta({ errore: 'Storia non trovata.' }, 404, h);
  if (d.stato === 'cancella') { await env.CASETTA.delete(k); await env.CASETTA.delete('foto:' + d.id); return risposta({ ok: true }, 200, h); }
  const s = JSON.parse(v); s.stato = d.stato === 'scelta' ? 'scelta' : 'nuova';
  // le storie scelte non scadono più
  await env.CASETTA.put(k, JSON.stringify(s), { metadata: { nome: s.nome, data: s.data, foto: s.foto, stato: s.stato } });
  if (s.stato === 'scelta' && s.foto) { const f = await env.CASETTA.get('foto:' + s.id); if (f) await env.CASETTA.put('foto:' + s.id, f); }
  return risposta({ ok: true }, 200, h);
}

// ---------- Vertex AI (16 dic 2026, chiesto da Adelice) ----------
// Se su Cloudflare c'e' il segreto GCP_SA_KEY (il file JSON della chiave dell'account di servizio za-ia),
// immagini e video passano da Vertex AI e consumano il credito di Google Cloud (i 269).
// Se GCP_SA_KEY manca, tutto resta come prima (chiave GEMINI_KEY di AI Studio). La chat e i testi restano sempre su GEMINI_KEY.
const MODELLO_VIDEO_VERTEX = 'veo-3.1-fast-generate-001';
let tokenVertex = null, scadenzaVertex = 0;
function vertexAcceso(env) { return !!(env.GCP_SA_KEY && String(env.GCP_SA_KEY).trim()); }
function datiVertex(env) { return JSON.parse(String(env.GCP_SA_KEY).trim()); }
function b64url(x) {
  const u = typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(x);
  let bin = ''; for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function chiaveVertex(env) {
  if (tokenVertex && Date.now() < scadenzaVertex) return tokenVertex;
  const sa = datiVertex(env);
  const pem = String(sa.private_key || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = base64InByte(pem);
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const ora = Math.floor(Date.now() / 1000);
  const testa = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const corpo = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: ora, exp: ora + 3600 }));
  const firmaJwt = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(testa + '.' + corpo)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + testa + '.' + corpo + '.' + firmaJwt });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('La chiave di Vertex (GCP_SA_KEY) non funziona: ' + (j.error_description || j.error || ('errore ' + r.status)));
  tokenVertex = j.access_token; scadenzaVertex = Date.now() + 50 * 60 * 1000;
  return tokenVertex;
}
// Immagini: stessa richiesta di prima, ma su Vertex se c'e' GCP_SA_KEY. Restituisce una Response come fetch.
async function googleImmagini(env, corpo) {
  const modello = env.MODELLO_IMMAGINI || MODELLO_IMMAGINI;
  if (!vertexAcceso(env)) {
    return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY }, body: JSON.stringify(corpo)
    });
  }
  let tok;
  try { tok = await chiaveVertex(env); } catch (e) { return new Response(JSON.stringify({ error: { message: String(e.message || e) } }), { status: 401 }); }
  const progetto = datiVertex(env).project_id, luogo = env.VERTEX_LUOGO_IMMAGINI || 'global';
  const host = luogo === 'global' ? 'aiplatform.googleapis.com' : luogo + '-aiplatform.googleapis.com';
  return fetch(`https://${host}/v1/projects/${progetto}/locations/${luogo}/publishers/google/models/${modello}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok }, body: JSON.stringify(corpo)
  });
}
// Video con Veo su Vertex: parte, aspetta che Google finisca (1-3 minuti) e restituisce { data, mime_type } oppure { errore }
async function videoVertex(env, opz) {
  let tok;
  try { tok = await chiaveVertex(env); } catch (e) { return { errore: String(e.message || e) }; }
  const progetto = datiVertex(env).project_id, luogo = env.VERTEX_LUOGO_VIDEO || 'us-central1';
  const modello = env.MODELLO_VIDEO_VERTEX || MODELLO_VIDEO_VERTEX;
  const base = `https://${luogo}-aiplatform.googleapis.com/v1/projects/${progetto}/locations/${luogo}/publishers/google/models/${modello}`;
  const istanza = { prompt: opz.prompt };
  if (opz.modo === 'foto' && opz.foto[0]) istanza.image = { bytesBase64Encoded: opz.foto[0].base64, mimeType: opz.foto[0].tipo || 'image/jpeg' };
  if (opz.modo === 'ingredienti' && opz.foto.length) istanza.referenceImages = opz.foto.map(x => ({ image: { bytesBase64Encoded: x.base64, mimeType: x.tipo || 'image/jpeg' }, referenceType: 'asset' }));
  if (opz.modo === 'estendi' && opz.video) istanza.video = { bytesBase64Encoded: opz.video, mimeType: 'video/mp4' };
  // 17 dic: la durata la sceglie Adelice (4, 6 o 8 secondi); con le foto ingredienti e con Estendi Veo vuole 8
  const durata = (opz.modo === 'ingredienti' || opz.modo === 'estendi') ? 8 : ([4, 6, 8].includes(+opz.durata) ? +opz.durata : 8);
  const parametri = { aspectRatio: opz.formato, sampleCount: 1, durationSeconds: durata, generateAudio: true, resolution: opz.risoluzione };
  const avvio = await fetch(base + ':predictLongRunning', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok }, body: JSON.stringify({ instances: [istanza], parameters: parametri }) });
  const ja = await avvio.json().catch(() => ({}));
  if (!avvio.ok || !ja.name) return { errore: erroreChiaro(ja, avvio.status) };
  for (let i = 0; i < 40; i++) { // al massimo circa 6 minuti
    await new Promise(r => setTimeout(r, 9000));
    const c = await fetch(base + ':fetchPredictOperation', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok }, body: JSON.stringify({ operationName: ja.name }) });
    const jc = await c.json().catch(() => ({}));
    if (!c.ok) return { errore: erroreChiaro(jc, c.status) };
    if (!jc.done) continue;
    if (jc.error) return { errore: erroreChiaro({ error: jc.error }, 500) };
    const v = ((jc.response || {}).videos || [])[0];
    if (v && v.bytesBase64Encoded) return { data: v.bytesBase64Encoded, mime_type: v.mimeType || 'video/mp4' };
    if ((jc.response || {}).raiMediaFilteredCount) return { errore: 'Google ha bloccato il video per le sue regole di sicurezza. Prova a cambiare le parole o la foto.' };
    return { errore: 'Google non ha restituito il video. Riprova o cambia il prompt.' };
  }
  return { errore: 'Google ci sta mettendo troppo. Riprova fra qualche minuto.' };
}

// ---------- Archivio delle foto dei personaggi (solo Adelice): le registri una volta, ZA.IA le usa da sola quando nomini il personaggio ----------
// 13 dic 2026: gli errori di Google spiegati in italiano semplice (prima arrivavano in inglese)
function erroreChiaro(j, status) {
  const m = String((j && j.error && (j.error.message || j.error.status)) || '');
  if (/API key not valid|API_KEY_INVALID|API key expired/i.test(m)) return 'La chiave di Google non funziona (scaduta o sbagliata): va ricontrollata su Cloudflare, nel segreto GEMINI_KEY di za-ia.';
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(m)) return 'Per adesso hai finito la quota gratis di Google. Riprova fra un po\' (la quota si ricarica da sola).';
  if (status === 503 || /overloaded|UNAVAILABLE/i.test(m)) return 'Google in questo momento è sovraccarico. Riprova fra un minuto.';
  if (status === 403 || /PERMISSION_DENIED/i.test(m)) return 'Google dice che l\'account di servizio za-ia non ha il permesso (ruolo Agent Platform User / Vertex AI User) oppure il modello non è attivo sul progetto: ' + m;
  if (/billing|FAILED_PRECONDITION|paid/i.test(m)) return 'Questa cosa di Google è a pagamento e sulla chiave non è attiva la fatturazione.';
  if (/SAFETY|blocked|prohibited/i.test(m)) return 'Google ha bloccato la richiesta per le sue regole di sicurezza. Prova a cambiare le parole o la foto.';
  return 'Google: ' + (m || ('errore ' + status));
}

function norm(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function chiaveRif(nome) { return 'rif:' + norm(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

async function elencoRif(env) {
  const out = []; let cursor;
  do {
    const l = await env.CASETTA.list({ prefix: 'rif:', cursor });
    for (const k of l.keys) out.push({ chiave: k.name, nome: (k.metadata && k.metadata.nome) || k.name.slice(4), alias: (k.metadata && k.metadata.alias) || [] });
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  // voce e carattere stanno in una scheda di testo a parte (rift:...)
  await Promise.all(out.map(async r => {
    const t = await env.CASETTA.get('rift:' + r.chiave.slice(4));
    let j = {}; if (t) try { j = JSON.parse(t); } catch (e) {}
    r.voce = j.voce || ''; r.carattere = j.carattere || '';
  }));
  return out;
}

// tutte le schede dell'archivio in poche righe, per ricordare sempre il carattere e la voce di ogni personaggio
async function schedeArchivio(env) {
  if (!env.CASETTA) return '';
  const l = await elencoRif(env);
  if (!l.length) return '';
  return '\n\nSCHEDE DELL\'ARCHIVIO DI ADELICE (sono le più aggiornate: se dicono qualcosa di diverso dalla descrizione sopra, vale l\'archivio):\n' +
    l.map(r => '- ' + r.nome + (r.alias.length ? ' (anche ' + r.alias.join(', ') + ')' : '') + (r.carattere ? ' — CARATTERE: ' + r.carattere : '') + (r.voce ? ' — VOCE: ' + r.voce : ' — voce non registrata')).join('\n');
}

// trova i personaggi registrati nominati nel testo (nome o soprannomi) e restituisce le loro foto (massimo 4)
async function fotoNominate(env, testo) {
  if (!env.CASETTA) return [];
  const t = ' ' + norm(testo).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const trovati = [];
  for (const r of await elencoRif(env)) {
    const nomi = [r.nome].concat(r.alias).map(n => norm(n).replace(/[^a-z0-9]+/g, ' ').trim()).filter(Boolean);
    if (nomi.some(n => t.includes(' ' + n + ' '))) trovati.push(r);
    if (trovati.length >= 4) break;
  }
  const foto = [];
  for (const r of trovati) {
    const v = await env.CASETTA.get(r.chiave);
    if (v) try { const j = JSON.parse(v); foto.push({ nome: r.nome, voce: r.voce, carattere: r.carattere, tipo: j.tipo || 'image/jpeg', base64: j.base64 }); } catch (e) {}
  }
  return foto;
}

async function archivioRif(env, d, h) {
  if (!env.CASETTA) return risposta({ errore: "L'archivio non è collegato (manca CASETTA)." }, 503, h);
  if (d.azione === 'rif_elenco') return risposta({ foto: (await elencoRif(env)).map(r => ({ nome: r.nome, alias: r.alias, voce: r.voce, carattere: r.carattere })) }, 200, h);
  const nomi = String(d.nome || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!nomi.length) return risposta({ errore: 'Scrivi il nome del personaggio.' }, 400, h);
  const k = chiaveRif(nomi[0]);
  if (k === 'rif:') return risposta({ errore: 'Nome non valido.' }, 400, h);
  if (d.azione === 'rif_salva') {
    // si può salvare: la foto, la voce (scritta), oppure un audio da cui ZA.IA ricava la descrizione della voce
    const vecchio = await env.CASETTA.get(k);
    let base = null;
    if (vecchio) try { base = JSON.parse(vecchio); } catch (e) {}
    const kt = 'rift:' + k.slice(4);
    let info = {}; const vt = await env.CASETTA.get(kt); if (vt) try { info = JSON.parse(vt); } catch (e) {}
    const im = d.immagine;
    if (im && im.base64) {
      if (im.base64.length > 7000000) return risposta({ errore: 'La foto è troppo grande.' }, 400, h);
      base = { tipo: im.tipo || 'image/jpeg', base64: im.base64 };
    }
    if (!base) return risposta({ errore: 'Scegli la foto del personaggio.' }, 400, h);
    let voce = typeof d.voce === 'string' ? d.voce.trim() : (info.voce || '');
    const carattere = (typeof d.carattere === 'string' ? d.carattere.trim() : (info.carattere || '')).slice(0, 600);
    if (d.audio && d.audio.base64) {
      if (d.audio.base64.length > 9000000) return risposta({ errore: "L'audio è troppo lungo: bastano 10-20 secondi." }, 400, h);
      const ga = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.MODELLO || MODELLO_PREDEFINITO}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [
          { text: `Ascolta questa registrazione: è la voce (o il verso) del personaggio "${nomi[0]}" della serie animata La Banda di Zora. Descrivi la voce in UNA riga in italiano, massimo 200 caratteri, utile per un generatore di video (Veo): tono (acuto/medio/grave), età apparente, maschile/femminile, ritmo, carattere (dolce, sfacciata, buffa...), accento se c'è. Solo la descrizione, niente altro.` },
          { inline_data: { mime_type: d.audio.tipo || 'audio/webm', data: d.audio.base64 } }
        ] }], generationConfig: { temperature: 0.2 } })
      });
      const ja = await ga.json().catch(() => ({}));
      if (!ga.ok) return risposta({ errore: 'Non riesco ad ascoltare l\'audio: ' + erroreChiaro(ja, ga.status) }, 502, h);
      const desc = ((((ja.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim();
      if (desc) voce = desc;
    }
    voce = voce.slice(0, 300);
    await env.CASETTA.put(k, JSON.stringify(base), { metadata: { nome: nomi[0].slice(0, 40), alias: nomi.slice(1, 6).map(a => a.slice(0, 40)) } });
    await env.CASETTA.put(kt, JSON.stringify({ voce, carattere }));
    return risposta({ ok: true, voce, carattere }, 200, h);
  }
  if (d.azione === 'rif_foto') {
    const v = await env.CASETTA.get(k);
    if (!v) return risposta({ errore: 'Foto non trovata.' }, 404, h);
    const j = JSON.parse(v); return risposta({ immagine: { tipo: j.tipo, base64: j.base64 } }, 200, h);
  }
  if (d.azione === 'rif_cancella') { await env.CASETTA.delete(k); await env.CASETTA.delete('rift:' + k.slice(4)); return risposta({ ok: true }, 200, h); }
  return risposta({ errore: 'Azione sconosciuta.' }, 400, h);
}

// ---------- Mini film: memoria dei progetti (salvati in Workers KV, collegamento CASETTA) ----------
const RE_FILM = /\[\[MINIFILM\]\]([\s\S]*?)\[\[\/MINIFILM\]\]/g;
function chiaveFilm(t) { return 'film:' + norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }

// toglie il blocco [[MINIFILM]] dalla risposta e lo salva
async function salvaFilm(env, testo) {
  const salvati = [];
  if (!testo || testo.indexOf('[[MINIFILM]]') < 0) return { testo, salvati };
  for (const m of testo.matchAll(RE_FILM)) {
    try {
      const f = JSON.parse(m[1].trim());
      const titolo = String(f.titolo || '').replace(/^\s*mini\s*film\s*[—–-]?\s*/i, '').trim().slice(0, 80);
      if (!titolo || !env.CASETTA) continue;
      const k = chiaveFilm(titolo);
      const prima = JSON.parse(await env.CASETTA.get(k) || '{}');
      const scene = Array.isArray(f.scene) && f.scene.length ? f.scene.slice(0, 60).map(x => String(x).slice(0, 400)) : (prima.scene || []);
      const film = {
        titolo, durata: String(f.durata || prima.durata || '').slice(0, 30),
        storia: String(f.storia || prima.storia || '').slice(0, 1500), scene,
        fatte: Math.max(0, Math.min(scene.length, parseInt(f.fatte, 10) || 0)),
        aggiornato: new Date().toISOString()
      };
      await env.CASETTA.put(k, JSON.stringify(film), { metadata: { titolo, aggiornato: film.aggiornato } });
      salvati.push(titolo);
    } catch (e) {}
  }
  return { testo: testo.replace(RE_FILM, '').trim(), salvati };
}

async function elencoFilm(env) {
  if (!env.CASETTA) return [];
  const l = await env.CASETTA.list({ prefix: 'film:', limit: 50 });
  const out = [];
  for (const k of l.keys) { const v = await env.CASETTA.get(k.name); if (v) try { out.push(JSON.parse(v)); } catch (e) {} }
  return out.sort((a, b) => (b.aggiornato || '').localeCompare(a.aggiornato || ''));
}

// i mini film salvati, da dare a ZA.IA come memoria (i 6 più recenti)
async function memoriaFilm(env) {
  const l = (await elencoFilm(env)).slice(0, 6);
  if (!l.length) return '';
  return '\n\nMINI FILM SALVATI (memoria dei progetti di Adelice):\n' + l.map(f =>
    `- MINI FILM — ${f.titolo} (${f.durata || 'durata non detta'}), scene fatte: ${f.fatte}/${f.scene.length}\n  Storia: ${f.storia}\n  ` + f.scene.join('\n  ')).join('\n');
}

// ---------- Il mio archivio: tutte le cose di Adelice, con la ricerca (Workers KV, collegamento CASETTA) ----------
// Testi (scene, prompt, storyboard, mini film, note) e file fino a ~15 MB (foto, video corti, audio).
const TIPI_ARCHIVIO = ['cartone', 'serie', 'mini film', 'scena', 'prompt', 'storyboard', 'foto', 'video', 'audio', 'nota'];
const MAX_FILE_B64 = 20 * 1024 * 1024; // senza magazzino R2: circa 15 MB di file (Workers KV tiene al massimo 25 MB per voce)
const MAX_FILE_B64_R2 = 95 * 1024 * 1024; // con il magazzino R2 (collegamento MAGAZZINO): circa 70 MB per file, 10 GB gratis in tutto

// chiave per aprire un file del magazzino senza scrivere il codice segreto nell'indirizzo
async function firma(env, id) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.CODICE + ':archivio:' + id));
  return Array.from(new Uint8Array(b)).slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}
function base64InByte(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

async function archivio(req, env, d, h) {
  if (!env.CASETTA) return risposta({ errore: 'L\'archivio non è collegato (manca CASETTA).' }, 503, h);
  if (d.azione === 'arch_salva') {
    const titolo = String(d.titolo || '').trim().slice(0, 120);
    const testo = String(d.testo || '').slice(0, 60000);
    if (!titolo && !testo && !d.file) return risposta({ errore: 'Non c\'è niente da salvare.' }, 400, h);
    let file = null;
    if (d.file && d.file.base64) {
      if (d.file.base64.length > (env.MAGAZZINO ? MAX_FILE_B64_R2 : MAX_FILE_B64)) return risposta({ errore: env.MAGAZZINO ? 'Il file è troppo grande (massimo circa 70 MB).' : 'Il file è troppo grande (massimo circa 15 MB finché non colleghi il magazzino R2).' }, 413, h);
      file = { tipo: String(d.file.tipo || 'application/octet-stream').slice(0, 60), nome: String(d.file.nome || '').slice(0, 120), base64: d.file.base64 };
    }
    const id = d.id && /^[a-z0-9-]{6,40}$/.test(d.id) ? d.id : Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 6);
    const prima = d.id ? JSON.parse(await env.CASETTA.get('arch:' + id) || '{}') : {};
    const voce = {
      id, titolo: titolo || (testo.split('\n').find(r => r.trim()) || '').slice(0, 80) || (file && file.nome) || (prima.titolo) || 'Senza titolo',
      tipo: TIPI_ARCHIVIO.includes(d.tipo) ? d.tipo : (prima.tipo || 'nota'),
      testo, tag: String(d.tag || '').slice(0, 200),
      file: file ? { tipo: file.tipo, nome: file.nome, kb: Math.round(file.base64.length * 0.75 / 1024) } : (prima.file || null),
      data: prima.data || new Date().toISOString(), aggiornato: new Date().toISOString()
    };
    if (file && env.MAGAZZINO) { await env.MAGAZZINO.put('archivio/' + id, base64InByte(file.base64), { httpMetadata: { contentType: file.tipo } }); voce.file.r2 = true; }
    else if (file) await env.CASETTA.put('archf:' + id, JSON.stringify(file));
    await env.CASETTA.put('arch:' + id, JSON.stringify(voce), { metadata: { titolo: voce.titolo.slice(0, 80), tipo: voce.tipo } });
    await indiceSalva(env, voce);
    return risposta({ ok: true, voce }, 200, h);
  }
  if (d.azione === 'arch_cerca' && env.DB) {
    // ricerca veloce con il database D1 (13 dic 2026); se D1 dà problemi si usa la ricerca di prima, qui sotto
    try {
      await indicePronto(env);
      const parole = norm(d.cerca).split(/\s+/).filter(Boolean).slice(0, 10);
      const tipo = TIPI_ARCHIVIO.includes(d.tipo) ? d.tipo : '';
      const cond = [], par = [];
      if (tipo) { cond.push('tipo = ?'); par.push(tipo); }
      for (const p of parole) { cond.push("cerca LIKE ? ESCAPE '\\'"); par.push('%' + p.replace(/[\\%_]/g, c => '\\' + c) + '%'); }
      const dove = cond.length ? ' WHERE ' + cond.join(' AND ') : '';
      const tot = await env.DB.prepare('SELECT COUNT(*) AS n FROM archivio' + dove).bind(...par).first();
      const r = await env.DB.prepare('SELECT id FROM archivio' + dove + ' ORDER BY aggiornato DESC LIMIT 100').bind(...par).all();
      const voci = [];
      for (const riga of (r.results || [])) {
        const v = await env.CASETTA.get('arch:' + riga.id); if (!v) continue;
        let x; try { x = JSON.parse(v); } catch (e) { continue; }
        if (x.file && x.file.r2) x.file.url = new URL(req.url).origin + '/archivio/' + x.id + '?k=' + await firma(env, x.id);
        voci.push({ ...x, testo: (x.testo || '').slice(0, 4000) });
      }
      return risposta({ voci, totale: (tot && tot.n) || voci.length }, 200, h);
    } catch (e) { /* si passa alla ricerca di prima */ }
  }
  if (d.azione === 'arch_cerca') {
    // cerca in titolo, tipo, etichette e testo; tutte le parole devono esserci
    const parole = norm(d.cerca).split(/\s+/).filter(Boolean);
    const tipo = TIPI_ARCHIVIO.includes(d.tipo) ? d.tipo : '';
    const tutte = []; let cursor;
    do { const l = await env.CASETTA.list({ prefix: 'arch:', cursor, limit: 1000 }); tutte.push(...l.keys); cursor = l.list_complete ? null : l.cursor; } while (cursor);
    const voci = [];
    for (const k of tutte) {
      if (tipo && k.metadata && k.metadata.tipo !== tipo) continue;
      const v = await env.CASETTA.get(k.name); if (!v) continue;
      let x; try { x = JSON.parse(v); } catch (e) { continue; }
      const dove = norm([x.titolo, x.tipo, x.tag, x.testo, x.file && x.file.nome].join(' '));
      if (parole.every(p => dove.includes(p))) {
        if (x.file && x.file.r2) x.file.url = new URL(req.url).origin + '/archivio/' + x.id + '?k=' + await firma(env, x.id);
        voci.push({ ...x, testo: x.testo.slice(0, 4000) });
      }
    }
    voci.sort((a, b) => (b.aggiornato || '').localeCompare(a.aggiornato || ''));
    return risposta({ voci: voci.slice(0, 100), totale: voci.length }, 200, h);
  }
  if (d.azione === 'arch_file') {
    const f = await env.CASETTA.get('archf:' + String(d.id || ''));
    if (!f) return risposta({ errore: 'File non trovato.' }, 404, h);
    return risposta({ file: JSON.parse(f) }, 200, h);
  }
  if (d.azione === 'arch_cancella') {
    await env.CASETTA.delete('arch:' + String(d.id || '')); await env.CASETTA.delete('archf:' + String(d.id || ''));
    if (env.MAGAZZINO) await env.MAGAZZINO.delete('archivio/' + String(d.id || ''));
    if (env.DB) { try { await env.DB.prepare('DELETE FROM archivio WHERE id = ?').bind(String(d.id || '')).run(); } catch (e) { } }
    return risposta({ ok: true }, 200, h);
  }
  return risposta({ errore: 'Azione sconosciuta.' }, 400, h);
}

// ---- Indice dell'archivio nel database D1 (aggiunto il 13 dic 2026) ----
// I contenuti restano dove erano (CASETTA e MAGAZZINO); D1 tiene solo un indice per cercare veloce.
async function indiceSalva(env, x) {
  if (!env.DB) return;
  try {
    const cerca = norm([x.titolo, x.tipo, x.tag, x.testo, x.file && x.file.nome].join(' '));
    await env.DB.prepare('INSERT OR REPLACE INTO archivio (id, tipo, cerca, aggiornato) VALUES (?, ?, ?, ?)').bind(x.id, x.tipo || 'nota', cerca, x.aggiornato || '').run();
  } catch (e) { }
}
async function indicePronto(env) {
  // la prima volta copia nell'indice tutto quello che è già in archivio (una volta sola)
  if (await env.CASETTA.get('d1:indice-pronto')) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS archivio (id TEXT PRIMARY KEY, tipo TEXT, cerca TEXT, aggiornato TEXT)').run();
  let cursor;
  do {
    const l = await env.CASETTA.list({ prefix: 'arch:', cursor, limit: 1000 });
    for (const k of l.keys) {
      const v = await env.CASETTA.get(k.name); if (!v) continue;
      try { await indiceSalva(env, JSON.parse(v)); } catch (e) { }
    }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  await env.CASETTA.put('d1:indice-pronto', new Date().toISOString());
}

// ---- Video diretto con Google (aggiunto il 13 dic 2026) — SPENTO finché Adelice non lo accende ----
// 16 dic 2026: ACCESO di base (chiesto da Adelice). Si spegne solo mettendo VIDEO_DIRETTO = no su Cloudflare. È A PAGAMENTO (non c'è parte gratis):
// a 360p (scelto da Adelice il 13 dic: il piu' economico) circa 0,023 dollari al secondo, a 720p circa 0,07. Il video finito va nel Magazzino e ZA.IA ne dà il link.
const MODELLO_VIDEO = 'gemini-omni-1.2-flash';
function trovaVideo(o) {
  if (!o || typeof o !== 'object') return null;
  if (typeof o.data === 'string' && /^video\//.test(o.mime_type || o.mimeType || '')) return o;
  for (const k in o) { const r = trovaVideo(o[k]); if (r) return r; }
  return null;
}
async function videoDiretto(req, env, d, h) {
  if (String(env.VIDEO_DIRETTO || '').trim().toLowerCase() === 'no') return risposta({ errore: 'Il video diretto con Google è SPENTO (è a pagamento: circa 0,19 € per 8 secondi a 360p). Per ora usa Flow con il tuo abbonamento. Si accende quando vuoi tu.' }, 403, h);
  if (!env.MAGAZZINO) return risposta({ errore: 'Manca il Magazzino R2 per salvare il video.' }, 503, h);
  let prompt = String(d.prompt || '').trim().slice(0, 4000);
  if (!prompt) return risposta({ errore: 'Scrivi prima il prompt della scena.' }, 400, h);
  // 17 dic (Adelice): stile cartone fisso, mai "realistico"; Adelice sempre uguale alla sua foto (prima usciva a volte bianca, a volte nera)
  prompt = prompt.replace(/\b(foto)?realistic[oaie]?\b|\b(photo)?realistic(ally)?\b|\biper-?realistic[oaie]?\b|\bhyper-?realistic\b|\blive[- ]action\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  if (!/cartoon|cartone/i.test(prompt)) prompt = 'Animated cartoon, family cartoon style, not realistic. ' + prompt;
  if (/adelice/i.test(prompt)) prompt += ' Adelice must look exactly like her reference photo: same face, same skin colour, same hair; never change her or invent another woman.';
  // Tetto di spesa al mese (Adelice: 10-15 euro al mese per i suoi video). Arrivata al tetto ZA.IA si FERMA
  // e chiede: continua solo se Adelice dice di sì (oltre = true). Stima: 8 secondi a 360p = circa 0,19 euro (a 720p circa 0,56).
  const mese = new Date().toISOString().slice(0, 7), kSpesa = 'spesa-video:' + mese;
  const spesa = parseInt(await env.CASETTA.get(kSpesa) || '0', 10); // centesimi
  const tetto = Math.round(parseFloat(env.VIDEO_TETTO_EURO || '10') * 100);
  // qualità scelta da Adelice nell'app (13 dic): costo stimato per 8 secondi, in centesimi
  const COSTI = { '360p': 19, '720p': 56, '1080p': 84, '4k': 168 };
  const qualita = COSTI[d.qualita] ? d.qualita : (COSTI[env.VIDEO_QUALITA] ? env.VIDEO_QUALITA : '360p');
  // Studio (13 dic): modo testo / foto / ingredienti (fino a 3 foto) / estendi (allunga un video gia' fatto)
  const modoV = ['testo', 'foto', 'ingredienti', 'estendi'].includes(d.modo) ? d.modo : ((d.immagine || (d.immagini && d.immagini.length)) ? 'foto' : 'testo');
  // 16 dic: con Vertex (Veo 3.1 Fast, 8 secondi con audio, circa 0,15 dollari al secondo) il costo stimato è più alto e lo paga il credito di Google Cloud
  const COSTI_VERTEX = { '360p': 110, '720p': 110, '1080p': 110, '4k': 300 };
  const secondi = (modoV === 'ingredienti' || modoV === 'estendi') ? 8 : ([4, 6, 8].includes(+d.durata) ? +d.durata : 8);
  const costo = vertexAcceso(env) ? Math.round(COSTI_VERTEX[qualita] * secondi / 8) : (modoV === 'estendi' ? Math.round(COSTI[qualita] * 10 / 8) : COSTI[qualita]);
  if (spesa + costo > tetto && !d.oltre) return risposta({ limite: true, spesa: spesa / 100, tetto: tetto / 100, errore: `Stop: questo mese hai già speso circa ${(spesa / 100).toFixed(2)} € con Veo e il tetto è ${(tetto / 100).toFixed(2)} €. Questo video costa circa ${(costo / 100).toFixed(2)} €. Decidi tu se continuare.` }, 402, h);
  const input = [{ type: 'text', text: prompt }];
  const foto = (Array.isArray(d.immagini) ? d.immagini : (d.immagine ? [d.immagine] : [])).filter(x => x && x.base64).slice(0, 3);
  if (foto.some(x => x.base64.length > 7e6)) return risposta({ errore: 'Una foto è troppo grande.' }, 400, h);
  for (const x of foto) input.push({ type: 'image', data: x.base64, mime_type: x.tipo || 'image/jpeg' });
  let task = modoV === 'testo' ? 'text_to_video' : modoV === 'ingredienti' ? 'reference_to_video' : 'image_to_video';
  if (modoV === 'estendi') {
    const vid = /^[a-z0-9-]{6,40}$/.test(String(d.estendiId || '')) && await env.MAGAZZINO.get('archivio/' + d.estendiId);
    if (!vid) return risposta({ errore: 'Non trovo il video da allungare.' }, 404, h);
    const b = new Uint8Array(await vid.arrayBuffer()); let bin = ''; for (let i = 0; i < b.length; i += 32768) bin += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    input.push({ type: 'video', data: btoa(bin), mime_type: 'video/mp4' }); task = 'extend';
  }
  let v;
  if (vertexAcceso(env)) {
    // Vertex (credito Google Cloud): Veo fa 720p, 1080p o 4K; 360p diventa 720p
    v = await videoVertex(env, { prompt, modo: modoV, foto, durata: d.durata, formato: (d.formato === '9:16' || d.verticale) ? '9:16' : '16:9', risoluzione: qualita === '360p' ? '720p' : qualita, video: modoV === 'estendi' ? (input.find(x => x.type === 'video') || {}).data : null });
    if (v.errore) return risposta({ errore: v.errore }, 502, h);
  } else {
  const g = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
    body: JSON.stringify({ model: env.MODELLO_VIDEO || MODELLO_VIDEO, input, generation_config: { video_config: { task } }, response_format: { type: 'video', aspect_ratio: (d.formato === '9:16' || d.verticale) ? '9:16' : '16:9', resolution: qualita } })
  });
  const j = await g.json().catch(() => ({}));
  if (!g.ok) return risposta({ errore: erroreChiaro(j, g.status) }, 502, h);
  v = trovaVideo(j);
  if (!v) return risposta({ errore: 'Google non ha restituito il video. Riprova o cambia il prompt.' }, 502, h);
  }
  const id = 'video-' + Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 6);
  await env.MAGAZZINO.put('archivio/' + id, base64InByte(v.data), { httpMetadata: { contentType: v.mime_type || v.mimeType || 'video/mp4' } });
  const voce = { id, titolo: ('Video: ' + prompt).slice(0, 80), tipo: 'video', testo: prompt, tag: 'video diretto', file: { tipo: 'video/mp4', nome: id + '.mp4', kb: Math.round(v.data.length * 0.75 / 1024), r2: true }, data: new Date().toISOString(), aggiornato: new Date().toISOString() };
  await env.CASETTA.put('arch:' + id, JSON.stringify(voce), { metadata: { titolo: voce.titolo, tipo: 'video' } });
  await indiceSalva(env, voce);
  await env.CASETTA.put(kSpesa, String(spesa + costo), { expirationTtl: 60 * 60 * 24 * 400 });
  return risposta({ ok: true, spesa: (spesa + costo) / 100, tetto: tetto / 100, url: new URL(req.url).origin + '/archivio/' + id + '?k=' + await firma(env, id), voce }, 200, h);
}

// ---- Studio: crea un'immagine da testo (e fino a 3 foto di riferimento) — 13 dic 2026 ----
// Usa lo stesso modello di immagini di "Trasforma in cartone". Conta nel tetto di spesa (circa 0,04 € a immagine).
async function immagineStudio(req, env, d, h) {
  const prompt = String(d.prompt || '').trim().slice(0, 4000);
  if (!prompt) return risposta({ errore: 'Scrivi prima cosa vuoi nell\'immagine.' }, 400, h);
  const mese = new Date().toISOString().slice(0, 7), kSpesa = 'spesa-video:' + mese;
  const spesa = parseInt(await env.CASETTA.get(kSpesa) || '0', 10), tetto = Math.round(parseFloat(env.VIDEO_TETTO_EURO || '10') * 100), costo = 4;
  if (spesa + costo > tetto && !d.oltre) return risposta({ limite: true, spesa: spesa / 100, tetto: tetto / 100, errore: `Stop: questo mese hai già speso circa ${(spesa / 100).toFixed(2)} € e il tetto è ${(tetto / 100).toFixed(2)} €. Un'immagine costa circa 0,04 €. Decidi tu se continuare.` }, 402, h);
  const foto = (Array.isArray(d.immagini) ? d.immagini : []).filter(x => x && x.base64).slice(0, 3);
  if (foto.some(x => x.base64.length > 7e6)) return risposta({ errore: 'Una foto è troppo grande.' }, 400, h);
  const testo = 'Immagine della serie animata "La Banda di Zora", stile cartone animato per famiglie, luce calda. Ogni personaggio compare una sola volta, niente scritte. Se ci sono foto di riferimento, copia esattamente l\'aspetto dei personaggi. Richiesta: ' + prompt;
  const parts = [{ text: testo }].concat(foto.map(x => ({ inline_data: { mime_type: x.tipo || 'image/jpeg', data: x.base64 } })));
  const gi = await googleImmagini(env, { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: ['16:9', '9:16', '1:1'].includes(d.formato) ? d.formato : '16:9' } } });
  const ji = await gi.json().catch(() => ({}));
  if (!gi.ok) return risposta({ errore: erroreChiaro(ji, gi.status) }, 502, h);
  const pic = ((((ji.candidates || [])[0] || {}).content || {}).parts || []).find(p => p.inline_data || p.inlineData);
  const im = pic && (pic.inline_data || pic.inlineData);
  if (!im) return risposta({ errore: 'Google non ha creato l\'immagine. Prova a cambiare le parole.' }, 502, h);
  await env.CASETTA.put(kSpesa, String(spesa + costo), { expirationTtl: 60 * 60 * 24 * 400 });
  return risposta({ ok: true, immagine: { tipo: im.mime_type || im.mimeType || 'image/png', base64: im.data }, spesa: (spesa + costo) / 100, tetto: tetto / 100 }, 200, h);
}

// ---- Intelligenza di riserva: Workers AI (aggiunto il 13 dic 2026) ----
// Si usa SOLO se Claude e Google non rispondono, così Adelice non resta mai senza risposta.
const MODELLO_RISERVA = '@cf/meta/llama-4-scout-17b-16e-instruct';
async function rispostaDiRiserva(env, sistema, contents) {
  if (!env.AI) return null;
  try {
    const messages = [{ role: 'system', content: sistema }].concat(contents.map(c => ({
      role: c.role === 'model' ? 'assistant' : 'user',
      content: c.parts.filter(p => p.text).map(p => p.text).join('\n') || ' '
    })));
    const r = await env.AI.run(env.MODELLO_RISERVA || MODELLO_RISERVA, { messages, max_tokens: 4000 });
    const t = (r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || '';
    return typeof t === 'string' && t.trim() ? t.trim() : null;
  } catch (e) { return null; }
}

// ---------- 15 dic 2026: contatore anonimo del tempo nell'app (per gli sponsor), nel database D1 (collegamento DB) ----------
// Niente nomi né dati personali: solo un numero a caso per telefono, i secondi passati nell'app e le viste/tocchi degli sponsor.
let tabelleUso = false;
async function preparaUso(env) {
  if (tabelleUso) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS uso (giorno TEXT, dev TEXT, sec INTEGER, PRIMARY KEY (giorno, dev))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS uso_sponsor (giorno TEXT, nome TEXT, viste INTEGER, tocchi INTEGER, PRIMARY KEY (giorno, nome))').run();
  /* 17 dic: da dove, in che lingua, con che telefono, chi è nuovo, cosa si usa (sempre anonimo, niente indirizzo IP salvato) */
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS uso_info (giorno TEXT, dev TEXT, paese TEXT, lingua TEXT, disp TEXT, sistema TEXT, nuovo INTEGER, PRIMARY KEY (giorno, dev))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS uso_parti (giorno TEXT, parte TEXT, volte INTEGER, PRIMARY KEY (giorno, parte))').run();
  tabelleUso = true;
}
function giornoRoma(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d || new Date()); }
async function contaUso(env, d, h, req) {
  if (!env.DB) return risposta({ ok: false }, 200, h);
  const dev = String(d.dev || '');
  if (!/^[a-z0-9]{8,40}$/.test(dev)) return risposta({ ok: false }, 200, h);
  const sec = Math.max(0, Math.min(900, parseInt(d.sec, 10) || 0));
  const g = giornoRoma();
  try {
    await preparaUso(env);
    const ops = [];
    if (sec > 0) ops.push(env.DB.prepare('INSERT INTO uso (giorno, dev, sec) VALUES (?, ?, ?) ON CONFLICT (giorno, dev) DO UPDATE SET sec = sec + excluded.sec').bind(g, dev, sec));
    const sp = d.sp && typeof d.sp === 'object' ? d.sp : {};
    Object.keys(sp).slice(0, 20).forEach(function (n) {
      const nome = String(n).slice(0, 60), v = Math.max(0, Math.min(50, parseInt(sp[n].v, 10) || 0)), t = Math.max(0, Math.min(20, parseInt(sp[n].t, 10) || 0));
      if (nome && (v || t)) ops.push(env.DB.prepare('INSERT INTO uso_sponsor (giorno, nome, viste, tocchi) VALUES (?, ?, ?, ?) ON CONFLICT (giorno, nome) DO UPDATE SET viste = viste + excluded.viste, tocchi = tocchi + excluded.tocchi').bind(g, nome, v, t));
    });
    const paese = String((req && req.cf && req.cf.country) || '??').slice(0, 2).toUpperCase();
    const lingua = /^[a-z]{2}$/.test(String(d.lingua || '')) ? d.lingua : '??';
    const disp = ['telefono', 'tablet', 'tv', 'computer'].indexOf(d.disp) >= 0 ? d.disp : '??';
    const sistema = ['Android', 'iPhone', 'Altro'].indexOf(d.sistema) >= 0 ? d.sistema : 'Altro';
    ops.push(env.DB.prepare('INSERT INTO uso_info (giorno, dev, paese, lingua, disp, sistema, nuovo) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (giorno, dev) DO UPDATE SET paese = excluded.paese, lingua = excluded.lingua, disp = excluded.disp, sistema = excluded.sistema, nuovo = MAX(nuovo, excluded.nuovo)').bind(g, dev, paese, lingua, disp, sistema, d.nuovo ? 1 : 0));
    const PARTI = ['cartoni', 'canzoni', 'gioco', 'mangiando', 'casetta', 'regole'];
    const pa = d.parti && typeof d.parti === 'object' ? d.parti : {};
    PARTI.forEach(function (k) { const n = Math.max(0, Math.min(50, parseInt(pa[k], 10) || 0)); if (n) ops.push(env.DB.prepare('INSERT INTO uso_parti (giorno, parte, volte) VALUES (?, ?, ?) ON CONFLICT (giorno, parte) DO UPDATE SET volte = volte + excluded.volte').bind(g, k, n)); });
    if (ops.length) await env.DB.batch(ops);
  } catch (e) { return risposta({ ok: false }, 200, h); }
  return risposta({ ok: true }, 200, h);
}
async function numeriUso(env, h) {
  if (!env.DB) return risposta({ errore: 'Il database non è collegato (manca DB).' }, 503, h);
  await preparaUso(env);
  const oggi = giornoRoma(), mese = oggi.slice(0, 7);
  const dp = new Date(); dp.setUTCDate(1); dp.setUTCMonth(dp.getUTCMonth() - 1);
  const meseScorso = giornoRoma(new Date(Date.UTC(dp.getUTCFullYear(), dp.getUTCMonth(), 15))).slice(0, 7);
  async function periodo(cond, par) {
    const r = await env.DB.prepare('SELECT COUNT(DISTINCT dev) AS persone, COALESCE(SUM(sec), 0) AS sec FROM uso WHERE ' + cond).bind(par).first();
    const p = r ? r.persone : 0, s = r ? r.sec : 0;
    return { persone: p, ore: Math.round(s / 36) / 100, minutiMedi: p ? Math.round(s / p / 6) / 10 : 0 };
  }
  const sp = await env.DB.prepare('SELECT nome, SUM(viste) AS viste, SUM(tocchi) AS tocchi FROM uso_sponsor WHERE giorno LIKE ? GROUP BY nome ORDER BY viste DESC').bind(mese + '%').all();
  const d7 = giornoRoma(new Date(Date.now() - 6 * 86400000));
  async function gruppo(col) { const r = await env.DB.prepare('SELECT ' + col + ' AS k, COUNT(DISTINCT dev) AS n FROM uso_info WHERE giorno LIKE ? GROUP BY ' + col + ' ORDER BY n DESC LIMIT 20').bind(mese + '%').all(); return r.results || []; }
  async function nuovi(cond, par) { const r = await env.DB.prepare('SELECT COUNT(DISTINCT dev) AS n FROM uso_info WHERE nuovo = 1 AND ' + cond).bind(par).first(); return r ? r.n : 0; }
  const parti = await env.DB.prepare('SELECT parte AS k, SUM(volte) AS n FROM uso_parti WHERE giorno LIKE ? GROUP BY parte ORDER BY n DESC').bind(mese + '%').all();
  const extra = { settimana: await periodo('giorno >= ?', d7), nuoviOggi: await nuovi('giorno = ?', oggi), nuoviSettimana: await nuovi('giorno >= ?', d7), nuoviMese: await nuovi('giorno LIKE ?', mese + '%'),
    paesi: await gruppo('paese'), lingue: await gruppo('lingua'), sistemi: await gruppo('sistema'), dispositivi: await gruppo('disp'), parti: parti.results || [] };
  const giorni = await env.DB.prepare('SELECT giorno, COUNT(*) AS persone, SUM(sec) AS sec FROM uso WHERE giorno LIKE ? GROUP BY giorno ORDER BY giorno').bind(mese + '%').all();
  return risposta({
    oggi: await periodo('giorno = ?', oggi), mese: await periodo('giorno LIKE ?', mese + '%'), meseScorso: await periodo('giorno LIKE ?', meseScorso + '%'),
    ...extra,
    nomeMese: mese, nomeMeseScorso: meseScorso, sponsor: sp.results || [],
    giorni: (giorni.results || []).map(x => ({ giorno: x.giorno, persone: x.persone, ore: Math.round(x.sec / 36) / 100 }))
  }, 200, h);
}

function cors(req, env) {
  const origin = req.headers.get('Origin') || '';
  const ok = (env.ORIGINI || '*').split(',').map(s => s.trim());
  const allow = ok.includes('*') || ok.includes(origin) ? (origin || '*') : 'null';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-ZAIA-Codice',
    'Vary': 'Origin'
  };
}

function risposta(obj, status, h) {
  return new Response(JSON.stringify(obj), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });
}

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    if (req.method === 'GET' && env.MAGAZZINO && env.CODICE) {
      const u = new URL(req.url), m = u.pathname.match(/^\/archivio\/([a-z0-9-]{6,40})$/);
      if (m) {
        if (u.searchParams.get('k') !== await firma(env, m[1])) return new Response('Non permesso', { status: 403 });
        const o = await env.MAGAZZINO.get('archivio/' + m[1], { range: req.headers });
        if (!o) return new Response('Non trovato', { status: 404 });
        const hd = new Headers(); o.writeHttpMetadata(hd); hd.set('etag', o.httpEtag); hd.set('Accept-Ranges', 'bytes'); hd.set('Cache-Control', 'private, max-age=3600');
        if (o.range) { const s = o.range.offset || 0, len = o.range.length || (o.size - s); hd.set('Content-Range', `bytes ${s}-${s + len - 1}/${o.size}`); return new Response(o.body, { status: 206, headers: hd }); }
        return new Response(o.body, { headers: hd });
      }
    }
    if (req.method !== 'POST') return risposta({ ok: true, chi: 'ZA.IA è sveglia' }, 200, h);

    // 13 dic: confronto senza spazi all'inizio o alla fine (uno spazio incollato per sbaglio non blocca piu' Adelice)
    const adelice = !!env.CODICE && String(req.headers.get('X-ZAIA-Codice') || '').trim() === String(env.CODICE).trim();
    // Limite di velocità (13 dic 2026): chi non è Adelice può fare poche richieste al minuto
    // (protegge la Casetta e il codice segreto da chi prova a indovinarlo). Adelice non ha limiti.
    if (!adelice && env.LIMITE) {
      try {
        const { success } = await env.LIMITE.limit({ key: req.headers.get('CF-Connecting-IP') || 'x' });
        if (!success) return risposta({ errore: 'Troppe richieste in poco tempo. Aspetta un minuto e riprova.' }, 429, h);
      } catch (e) { }
    }
    if (!env.GEMINI_KEY) return risposta({ errore: 'Manca la chiave di Google (segreto GEMINI_KEY).' }, 500, h);

    let dati;
    try { dati = await req.json(); } catch (e) { return risposta({ errore: 'Richiesta non valida.' }, 400, h); }

    // Gli UTENTI possono fare una cosa sola: mandare una storia (con foto facoltativa di animali).
    // Non creano mai cartoni: i cartoni li crea solo Adelice, per le 4 storie che sceglie ogni mese.
    if (!adelice) {
      if (dati.azione === 'storia') return mandaStoria(req, env, dati, h);
      if (dati.azione === 'conta') return contaUso(env, dati, h, req);
      return risposta({ errore: 'Codice sbagliato: il cervello di ZA.IA risponde solo ad Adelice.' }, 401, h);
    }
    // 13 dic 2026: quali intelligenze sono accese (per la casella "Chi lavora per ZA.IA")
    if (dati.azione === 'motori') return risposta({ google: !!env.GEMINI_KEY, vertex: vertexAcceso(env), claude: !!env.ANTHROPIC_KEY, riserva: !!env.AI, video: String(env.VIDEO_DIRETTO || '').trim().toLowerCase() !== 'no' && !!env.MAGAZZINO, videoPerche: !env.MAGAZZINO ? 'manca il Magazzino R2' : (String(env.VIDEO_DIRETTO || '').trim().toLowerCase() === 'no' ? 'VIDEO_DIRETTO = no' : ''),
      spesaVideo: parseInt(await env.CASETTA.get('spesa-video:' + new Date().toISOString().slice(0, 7)) || '0', 10) / 100, tettoVideo: parseFloat(env.VIDEO_TETTO_EURO || '10') }, 200, h);
    if (dati.azione === 'conta') return contaUso(env, dati, h, req);
    if (dati.azione === 'numeri') return numeriUso(env, h);
    if (dati.azione === 'video') return videoDiretto(req, env, dati, h);
    if (dati.azione === 'immagine') return immagineStudio(req, env, dati, h);
    if (dati.azione === 'storie') return elencoStorie(env, dati, h);
    if (dati.azione === 'film_elenco') return risposta({ film: await elencoFilm(env) }, 200, h);
    if (dati.azione === 'film_cancella') { if (env.CASETTA) await env.CASETTA.delete(chiaveFilm(dati.titolo)); return risposta({ ok: true }, 200, h); }
    if (/^rif_/.test(String(dati.azione || ''))) return archivioRif(env, dati, h);
    if (/^arch_/.test(String(dati.azione || ''))) return archivio(req, env, dati, h);
    if (dati.azione === 'foto') return leggiFoto(env, dati, h);
    if (dati.azione === 'segna') return segnaStoria(env, dati, h);


    // Trasforma una foto in cartone (solo Adelice). Con "solo animali" toglie le persone e controlla due volte.
    if (dati.azione === 'cartone') {
      const soloAnimali = !!dati.soloAnimali;
      const im = dati.immagine;
      if (!im || !im.base64 || im.base64.length > 7000000) return risposta({ errore: 'Allega una foto (non troppo grande).' }, 400, h);
      // 1) nella foto deve esserci almeno un animale
      const animale = !soloAnimali ? 'SI' : await chiedi(env, "In questa foto c'è almeno un animale (cane, gatto, scoiattolo, lucertola, uccello o altro animale)?", im);
      if (animale === 'NO') return risposta({ errore: 'In questa foto non vedo nessun animale. ZA.IA trasforma in cartone solo gli animali.' }, 422, h);
      let testo = CARTONE + (soloAnimali ? '\n' + REGOLA_UTENTI : '');
      if (dati.medaglietta) testo += '\n- Aggiungi al cane un collare dorato elegante con una medaglietta a forma di Z (il simbolo della Banda di Zora).';
      if (dati.nota) testo += '\nRichiesta di Adelice: ' + String(dati.nota).slice(0, 1000);
      const gi = await googleImmagini(env, {
          contents: [{ role: 'user', parts: [{ text: testo }, { inline_data: { mime_type: im.tipo || 'image/jpeg', data: im.base64 } }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        });
      const ji = await gi.json().catch(() => ({}));
      if (!gi.ok) return risposta({ errore: erroreChiaro(ji, gi.status) }, 502, h);
      const parts = (((ji.candidates || [])[0] || {}).content || {}).parts || [];
      const pic = parts.find(p => p.inline_data || p.inlineData);
      const d = pic && (pic.inline_data || pic.inlineData);
      const nota = parts.map(p => p.text || '').join('').trim();
      if (!d) return risposta({ errore: 'Google non ha creato l\'immagine. ' + (nota || 'Prova con un\'altra foto.') }, 502, h);
      const fatta = { tipo: d.mime_type || d.mimeType || 'image/png', base64: d.data };
      // 2) controllo finale: nel cartone non deve esserci nessun essere umano
      const umano = !soloAnimali ? 'NO' : await chiedi(env, "In questa immagine c'è un essere umano, un bambino, oppure una parte del corpo umano (volto, mano, braccio, gamba, sagoma)?", fatta);
      if (umano !== 'NO') return risposta({ errore: umano === 'SI' ? 'Nel cartone era rimasta una persona, quindi ZA.IA lo ha scartato. Riprova, oppure usa una foto con solo l\'animale.' : 'Non sono riuscita a controllare il cartone, quindi non lo mostro. Riprova.' }, 422, h);
      return risposta({ immagine: fatta, testo: nota }, 200, h);
    }

    // Fotogramma per continuare la scena: ultimo fotogramma + 1-3 foto nuove (chi entra in scena). Solo Adelice.
    if (dati.azione === 'fotogramma') {
      const imgs = Array.isArray(dati.immagini) ? dati.immagini.filter(x => x && x.base64).slice(0, 4) : [];
      const usate = [];
      if (imgs.length < 4 && dati.nota) for (const f of await fotoNominate(env, dati.nota)) { if (imgs.length >= 4) break; imgs.push(f); usate.push(f.nome); }
      if (imgs.length < 2) return risposta({ errore: "Servono l'ultimo fotogramma e almeno una foto nuova (oppure scrivi nella richiesta il nome di un personaggio che hai registrato nelle Foto dei personaggi)." }, 400, h);
      if (imgs.some(x => x.base64.length > 7000000)) return risposta({ errore: 'Una foto è troppo grande.' }, 400, h);
      let testo = `La PRIMA immagine è l'ultimo fotogramma di una scena della serie animata "La Banda di Zora". Le immagini dopo sono foto di riferimento di chi deve ENTRARE in questa scena.
Crea il fotogramma successivo:
- Tieni IDENTICA la prima immagine: stesso luogo, stessa luce, stessa inquadratura, stesso stile da cartone, e tutti i personaggi che ci sono già, con lo stesso aspetto e più o meno nella stessa posizione.
- Aggiungi nella scena il personaggio (o i personaggi) delle foto di riferimento, copiando ESATTAMENTE il suo aspetto (razza, colori, macchie, orecchie, coda: se non ha la coda non aggiungerla, se ce l'ha lunga lasciala lunga, taglia) ma disegnato nello stesso stile da cartone della prima immagine, come se fosse sempre stato parte della serie.
- Mettilo in modo naturale, a terra, con proporzioni giuste rispetto agli altri. Non coprire i personaggi che c'erano già.
- Non inventare animali o persone in più. Ogni personaggio compare UNA SOLA VOLTA: nessun doppione. Niente scritte, loghi o marchi. Adelice resta elegante (niente scollature né spacchi).
- Stessa forma (verticale/orizzontale) della prima immagine.`;
      if (dati.nota) testo += '\nCosa succede (richiesta di Adelice): ' + String(dati.nota).slice(0, 1000);
      const parts = [{ text: testo }].concat(imgs.map(x => ({ inline_data: { mime_type: x.tipo || 'image/jpeg', data: x.base64 } })));
      const gf = await googleImmagini(env, { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } });
      const jf = await gf.json().catch(() => ({}));
      if (!gf.ok) return risposta({ errore: erroreChiaro(jf, gf.status) }, 502, h);
      const pf = (((jf.candidates || [])[0] || {}).content || {}).parts || [];
      const pic = pf.find(p => p.inline_data || p.inlineData);
      const d = pic && (pic.inline_data || pic.inlineData);
      const nota = pf.map(p => p.text || '').join('').trim();
      if (!d) return risposta({ errore: 'Google non ha creato il fotogramma. ' + (nota || 'Riprova o cambia foto.') }, 502, h);
      return risposta({ immagine: { tipo: d.mime_type || d.mimeType || 'image/png', base64: d.data }, testo: nota, riferimenti: usate }, 200, h);
    }

    // messaggi: [{ruolo:'io'|'zaia', testo:'...'}], immagine: {tipo:'image/jpeg', base64:'...'} (facoltativa, solo sull'ultimo messaggio)
    const msgs = Array.isArray(dati.messaggi) ? dati.messaggi.slice(-20) : [];
    if (!msgs.length) return risposta({ errore: 'Scrivi qualcosa.' }, 400, h);
    const contents = msgs.map((m, i) => {
      const parts = [{ text: String(m.testo || '').slice(0, 8000) }];
      if (i === msgs.length - 1 && dati.immagine && dati.immagine.base64 && dati.immagine.base64.length < 7000000) {
        parts.push({ inline_data: { mime_type: dati.immagine.tipo || 'image/jpeg', data: dati.immagine.base64 } });
      }
      return { role: m.ruolo === 'zaia' ? 'model' : 'user', parts };
    });
    // foto ufficiali dei personaggi nominati nell'ultimo messaggio (dall'archivio di Adelice)
    const rif = await fotoNominate(env, (msgs[msgs.length - 1] || {}).testo);
    if (rif.length) {
      const ultimo = contents[contents.length - 1];
      ultimo.parts.push({ text: 'Foto ufficiali dei personaggi nominati (archivio di Adelice), usale per controllare e descrivere il loro aspetto: ' + rif.map(r => r.nome).join(', ') });
      for (const r of rif) ultimo.parts.push({ text: 'Foto ufficiale di ' + r.nome + ':' + (r.voce ? ' (VOCE di ' + r.nome + ': ' + r.voce + ')' : '') }, { inline_data: { mime_type: r.tipo, data: r.base64 } });
    }

    // Cosa creiamo (scelto da Adelice nell'app): cartone da 8 secondi, serie animata o mini film
    const MODI = {
      cartone: 'CARTONE da 8 secondi: una scena singola e completa (inizio, battuta, finale comico) con il suo "Prompt per Flow".',
      serie: 'SERIE ANIMATA: episodio della serie "La Banda di Zora", con la sigla "Dog Friend Play" all\'inizio e alla fine, storyboard e scene da 8 secondi collegate.',
      film: 'MINI FILM' + (dati.durata ? ' da ' + String(dati.durata).slice(0, 20) : ' (durata ancora da scegliere: chiedila)') + ': segui le regole MINI FILM.'
    };
    const modo = MODI[dati.modo] ? '\n\nCOSA STIAMO CREANDO ADESSO (scelto da Adelice nell\'app): ' + MODI[dati.modo] : '';

    // Se c'è la chiave di Claude (segreto ANTHROPIC_KEY), a scrivere e pensare è Claude; altrimenti Gemini.
    // Le immagini (cartoni, fotogrammi) e i controlli della Casetta restano con Google.
    // 13 dic 2026: Adelice sceglie nell'app CHI lavora (casella "Chi lavora per ZA.IA").
    // '' = automatico (come prima), 'google' = Gemini, 'claude' = Claude (solo se c'è la chiave), 'riserva' = Cloudflare.
    const motore = String(dati.motore || '');
    if (motore === 'claude' && !env.ANTHROPIC_KEY) return risposta({ errore: 'Claude non è ancora acceso dentro ZA.IA: si accende quando metti la chiave di Claude (ANTHROPIC_KEY) nei segreti di za-ia su Cloudflare. Per ora scegli Gemini.' }, 400, h);
    if (motore === 'riserva') {
      const t = await rispostaDiRiserva(env, ZAIA + await schedeArchivio(env) + await memoriaFilm(env) + modo, contents);
      if (!t) return risposta({ errore: 'La riserva di Cloudflare non risponde in questo momento. Prova con Gemini.' }, 502, h);
      const fr = await salvaFilm(env, t);
      return risposta({ testo: fr.testo + (fr.salvati.length ? '\n\n💾 Salvato: MINI FILM — ' + fr.salvati.join(', ') : '') + (dati.immagine ? '\n\n⚠️ La riserva di Cloudflare legge solo il testo: la foto non l\'ha guardata.' : ''), riferimenti: rif.map(r => r.nome), motore: 'Riserva' }, 200, h);
    }
    let erroreClaude = '';
    if (env.ANTHROPIC_KEY && motore !== 'google') {
      const sistema = ZAIA + await schedeArchivio(env) + await memoriaFilm(env) + modo;
      const conv = [];
      contents.forEach(c => {
        const role = c.role === 'model' ? 'assistant' : 'user';
        const blocchi = c.parts.map(p => p.inline_data
          ? { type: 'image', source: { type: 'base64', media_type: p.inline_data.mime_type, data: p.inline_data.data } }
          : { type: 'text', text: p.text || ' ' });
        const prima = conv[conv.length - 1];
        if (prima && prima.role === role) prima.content.push(...blocchi); else conv.push({ role, content: blocchi });
      });
      while (conv.length && conv[0].role !== 'user') conv.shift();
      if (!conv.length) return risposta({ errore: 'Scrivi qualcosa.' }, 400, h);
      const c = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: env.MODELLO_CLAUDE || MODELLO_CLAUDE, max_tokens: 6000, system: sistema, messages: conv })
      });
      const jc = await c.json().catch(() => ({}));
      if (c.ok) {
        const fc = await salvaFilm(env, (jc.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
        return risposta({ testo: (fc.testo || 'Non ho una risposta, riprova con altre parole.') + (fc.salvati.length ? '\n\n💾 Salvato: MINI FILM — ' + fc.salvati.join(', ') : ''), riferimenti: rif.map(r => r.nome), motore: 'Claude' }, 200, h);
      }
      // 13 dic 2026: se Claude non risponde, invece di dare errore si prova con Google e poi con la riserva
      erroreClaude = 'Claude: ' + ((jc.error && jc.error.message) || ('errore ' + c.status));
    }

    const modello = env.MODELLO || MODELLO_PREDEFINITO;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`;
    const g = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: ZAIA + await schedeArchivio(env) + await memoriaFilm(env) + modo }] },
        contents,
        generationConfig: { temperature: 0.8, maxOutputTokens: 6000 }
      })
    });
    const j = await g.json().catch(() => ({}));
    if (!g.ok) {
      const msg = erroreChiaro(j, g.status);
      const riserva = await rispostaDiRiserva(env, ZAIA + await schedeArchivio(env) + await memoriaFilm(env) + modo, contents);
      if (riserva) {
        const fr = await salvaFilm(env, riserva);
        return risposta({ testo: fr.testo + (fr.salvati.length ? '\n\n💾 Salvato: MINI FILM — ' + fr.salvati.join(', ') : '') + '\n\n⚠️ Risposta di riserva: Claude e Google in questo momento non rispondono. Le foto non le ho potute guardare. Per le scene importanti riprova più tardi.', riferimenti: rif.map(r => r.nome), motore: 'Riserva' }, 200, h);
      }
      return risposta({ errore: (erroreClaude ? erroreClaude + ' — ' : '') + msg }, 502, h);
    }
    const fg = await salvaFilm(env, (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '');
    return risposta({ testo: (fg.testo || 'Non ho una risposta, riprova con altre parole.') + (fg.salvati.length ? '\n\n💾 Salvato: MINI FILM — ' + fg.salvati.join(', ') : ''), riferimenti: rif.map(r => r.nome) }, 200, h);
  }
};
